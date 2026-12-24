// Run interactively on a maintainer's machine. No package upload or Git tag.
import { execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { names } from './publish-alpha.mjs'

const repo = 'dclaumanndeveloper/tessurix'
const base = 'repos/' + repo + '/environments'
const target = base + '/npm'
const pattern = 'v*-alpha.*'
const registry = '--registry=https://registry.npmjs.org/'
// Invoke the Windows CLI with Node directly, without cmd.exe or shell quoting.
function windowsNpm() {
  const candidates = [
    process.env.APPDATA && join(process.env.APPDATA, 'npm'),
    dirname(process.execPath),
  ]
  for (const dir of candidates) {
    if (!dir) continue
    const cli = join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js')
    if (existsSync(cli)) return cli
  }
  throw Error('npm-cli.js não encontrado. Verifique a instalação do Node.js e do npm.')
}
const npmCli = process.platform === 'win32' ? windowsNpm() : undefined
function run(command, args, capture = false) {
  if (command === 'npm' && npmCli) {
    command = process.execPath
    args = [npmCli, ...args]
  }
  return execFileSync(command, args, {
    encoding: 'utf8', stdio: ['inherit', capture ? 'pipe' : 'inherit', 'inherit'],
  })?.trim()
}
const api = (path, ...args) => JSON.parse(run('gh', ['api', path, ...args], true))
const npm = (...args) => run('npm', [...args, registry])
// Node 24 can ship with an npm that predates the trust subcommand.
function supportsTrust(prefix) {
  try {
    return run('npm', [...prefix, 'trust', 'github', '--help'], true).includes('--allow-publish')
  } catch (error) {
    if (error.code === 'ENOENT') throw error
    return false
  }
}
const prefix = []
if (!supportsTrust(prefix)) {
  console.log('Usando npm 11.19.1 temporariamente para configurar Trusted Publishing.')
  prefix.push('exec', '--yes', '--ignore-scripts', registry, '--package=npm@11.19.1', '--', 'npm')
  if (!supportsTrust(prefix)) throw Error('Não foi possível executar npm trust com npm 11.19.1')
}
let interactive = false
async function configured(name) {
  let text
  if (!interactive) {
    try {
      text = run('npm', [...prefix, 'trust', 'list', name, '--json', registry], true)
    } catch (error) {
      // npm requires both streams to be TTYs for web OTP. Never echo captured
      // JSON errors: they can include private authUrl and doneUrl values.
      const code = /"code"\s*:\s*"(E[A-Z0-9_]+)"/.exec(error.stdout ?? '')?.[1]
      if (code !== 'EOTP') throw Error('Falha ao consultar ' + name + ': ' + (code ?? 'npm trust list'))
      interactive = true
    }
  }
  if (interactive) {
    if (!process.stdin.isTTY || !process.stdout.isTTY)
      throw Error('O npm exige 2FA. Execute --apply diretamente no terminal, sem redirecionar a saída.')
    console.log('\nConsulta de ' + name + '. Confirme a autenticação solicitada pelo npm.')
    npm(...prefix, 'trust', 'list', name)
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    try {
      console.log('Destino: ' + repo + ' / release.yml / ambiente npm / permissão publish')
      while (true) {
        const answer = await rl.question('Sem vínculo: criar | Vínculo igual ao destino: ok | Cancelar: sair > ')
        switch (answer.trim().toLowerCase()) {
          case 'ok': return true
          case 'criar': return false
          case 'sair': return null
          default: console.log('Digite criar, ok ou sair. Enter sozinho não escolhe uma opção.')
        }
      }
    } finally {
      rl.close()
    }
  }
  if (!text || text.startsWith('No trust configurations found')) return false
  const configs = [JSON.parse(text)].flat()
  if (!configs.length) return false
  if (configs.some(c => c.type === 'github' && c.repository === repo &&
      c.environment === 'npm' && c.file === 'release.yml' && c.permissions?.includes('createPackage'))) return true
  throw Error('Revise a configuração existente sem sobrescrevê-la: ' + name)
}

if (process.argv[2] === '--dry-run') {
  for (const name of names) trust(name, '--dry-run')
} else {
  if (process.argv[2] !== '--apply') throw Error('Use --dry-run ou --apply')
  run('gh', ['auth', 'status', '--hostname', 'github.com'])
  if (!api('repos/' + repo).permissions.admin) throw Error('Use uma conta administradora do Tessurix')
  try { npm('whoami') } catch { npm('login', '--auth-type=web'); npm('whoami') }
  const missing = []
  for (const name of names) {
    const result = await configured(name)
    if (result === null) {
      console.log('Cancelado antes de alterar ambientes ou vínculos.')
      process.exit(0)
    }
    if (!result) missing.push(name)
  }
  const environments = api(base + '?per_page=100')
  if (environments.total_count > environments.environments.length) throw Error('Revise a paginação dos ambientes')
  if (!environments.environments.some(e => e.name === 'npm')) {
    api(target, '--method', 'PUT', '-F', 'deployment_branch_policy[protected_branches]=false',
      '-F', 'deployment_branch_policy[custom_branch_policies]=true')
  }
  if (!api(target).deployment_branch_policy?.custom_branch_policies)
    throw Error('Revise as regras existentes do ambiente npm no GitHub')
  const policies = target + '/deployment-branch-policies'
  const allowed = p => p.type === 'tag' && p.name === pattern
  const rules = api(policies)
  if (rules.total_count === 0) api(policies, '--method', 'POST', '-f', 'type=tag', '-f', 'name=' + pattern)
  const verified = api(policies)
  if (verified.total_count !== 1 || !verified.branch_policies.every(allowed))
    throw Error('Revise as regras de tags existentes no ambiente npm')
  for (const name of missing) {
    trust(name, '--yes')
    // Interactive npm prints the registry's newly created configuration.
    if (!interactive && !(await configured(name))) throw Error('Publicador não confirmado para ' + name)
  }
  console.log('Configuração concluída. Confira os vínculos exibidos pelo npm.')
}
function trust(name, mode) {
  npm(...prefix, 'trust', 'github', name, '--repo=' + repo, '--file=release.yml', '--env=npm', '--allow-publish', mode)
}
