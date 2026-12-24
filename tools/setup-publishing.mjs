// Run interactively on a maintainer's machine. No package upload or Git tag.
import { execFileSync } from 'node:child_process'
import { names } from './publish-alpha.mjs'

const repo = 'dclaumanndeveloper/tessurix'
const base = 'repos/' + repo + '/environments'
const target = base + '/npm'
const pattern = 'v*-alpha.*'
const registry = '--registry=https://registry.npmjs.org/'
function run(command, args, capture = false) {
  return execFileSync(command, args, {
    encoding: 'utf8', stdio: ['inherit', capture ? 'pipe' : 'inherit', 'inherit'],
    shell: process.platform === 'win32' && command === 'npm',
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
function configured(name) {
  const text = run('npm', [...prefix, 'trust', 'list', name, '--json', registry], true)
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
  const missing = names.filter(name => !configured(name))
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
    if (!configured(name)) throw Error('Publicador não confirmado para ' + name)
  }
  console.log('Ambiente npm e seis Trusted Publishers verificados.')
}
function trust(name, mode) {
  npm(...prefix, 'trust', 'github', name, '--repo=' + repo, '--file=release.yml', '--env=npm', '--allow-publish', mode)
}
