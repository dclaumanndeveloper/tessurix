import { h, type ServerProps } from '../../runtime.js'
import Counter from './counter.client.js'
export const title = 'Recursos do servidor'
export default function Phase({ cookies }: ServerProps) {
  return (
    <main class="tx-stack p-6">
      <h1>{title}</h1>
      <p>Renderizado no servidor</p>
      <Counter label="Primeiro" initial={2} />
      <Counter label="Segundo" initial={8} />
      <a href="/phase/details">Detalhes</a>
      <a href="/phase/parallel">Carregar painéis</a>
      <a href="/phase/partial/demo">Abrir preferências</a>
      <form data-enhance="" method="post" action="/_actions/preference">
        <label>
          Cor
          <select name="color">
            <option value="azul">Azul</option>
            <option value="verde">Verde</option>
          </select>
        </label>
        <button type="submit">Salvar cor</button>
        <span role="status" />
      </form>
      <output>{cookies.get('phaseColor') ?? 'sem preferência'}</output>
    </main>
  )
}
