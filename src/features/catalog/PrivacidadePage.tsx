import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useCatalog } from '../../lib/store'
import { NOME_LOJA, useTitulo } from '../../lib/usePagina'
import { waLink } from '../../lib/whatsapp'

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-bold text-white">{titulo}</h2>
      <div className="mt-2 space-y-3">{children}</div>
    </section>
  )
}

/**
 * Política de privacidade. O texto descreve o que o código faz hoje: ao mudar o que a loja coleta, com quem compartilha
 * ou por quanto tempo guarda (convex/schema.ts, convex/rotinas.ts), atualize aqui e a data abaixo.
 * Não cite nomes de fornecedores de hospedagem, banco de dados ou IA: a categoria basta para o cliente e não expõe a infraestrutura.
 */
export function PrivacidadePage() {
  useTitulo(`Política de privacidade | ${NOME_LOJA}`)
  const whatsapp = useCatalog((s) => s.settings?.whatsapp_loja)
  return (
    <article className="mx-auto max-w-2xl pb-6 text-[15px] leading-relaxed text-white/75">
      <Link to="/" className="inline-flex min-h-10 items-center gap-1.5 text-sm text-white/70 hover:text-white">
        <ArrowLeft className="size-4" /> Voltar para a loja
      </Link>
      <h1 className="mt-3 font-display text-2xl font-bold leading-tight text-white">Política de privacidade</h1>
      <p className="mt-1 text-sm text-white/60">Atualizada em 29 de dezembro de 2026</p>
      <p className="mt-5">
        Esta página explica quais dados pessoais a {NOME_LOJA} recebe pelo site, para que usa, com quem compartilha e como você
        pode exercer os seus direitos, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, LGPD).
      </p>

      <Secao titulo="Quais dados recebemos">
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>No pedido:</strong> nome, telefone, endereço de entrega, produtos escolhidos e forma de pagamento.</li>
          <li><strong>Para emitir a etiqueta de envio:</strong> CPF ou CNPJ, quando a transportadora exige.</li>
          <li><strong>Na cotação de frete:</strong> o CEP informado.</li>
          <li><strong>Na Rifinha e na Lista misteriosa:</strong> nome e telefone.</li>
          <li><strong>Por segurança:</strong> o endereço de internet (IP).</li>
        </ul>
        <p>O site não pede nem guarda o número do seu cartão.</p>
      </Secao>

      <Secao titulo="Para que usamos">
        <ul className="list-disc space-y-2 pl-5">
          <li>Registrar, separar, cobrar e entregar o seu pedido, e falar com você sobre ele.</li>
          <li>Calcular o frete e emitir a etiqueta de envio.</li>
          <li>Preencher seu cadastro mais rápido em uma próxima compra.</li>
          <li>Organizar as dinâmicas de que você escolheu participar.</li>
          <li>Proteger o site contra fraudes e robôs, e cumprir obrigações legais.</li>
        </ul>
        <p>Não vendemos os seus dados.</p>
      </Secao>

      <Secao titulo="Com quem compartilhamos">
        <p>Só com quem ajuda a loja a funcionar, e apenas o necessário para cada serviço:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Entrega:</strong> transportadoras e serviços de frete e de motoboy (nome, telefone, endereço e, quando exigido, CPF ou CNPJ).</li>
          <li><strong>Endereço:</strong> serviços de consulta de CEP e mapa (CEP, rua, bairro e cidade, sem o seu nome).</li>
          <li><strong>Tecnologia:</strong> empresas que mantêm o site e apoiam o atendimento, inclusive com inteligência artificial.</li>
          <li><strong>Atendimento:</strong> WhatsApp, quando você fala com a loja por lá.</li>
          <li><strong>Pagamento:</strong> a instituição usada para receber o Pix ou o cartão.</li>
        </ul>
        <p>Algumas dessas empresas podem processar dados fora do Brasil. Também podemos compartilhar dados quando a lei ou uma autoridade exigir.</p>
      </Secao>

      <Secao titulo="Por quanto tempo guardamos">
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Pedidos e cadastro:</strong> enquanto forem necessários para o atendimento, a entrega e as obrigações legais.</li>
          <li><strong>CEP e cotações de frete:</strong> por até cerca de 90 dias.</li>
          <li><strong>Dados de segurança (IP):</strong> por poucos dias.</li>
          <li><strong>Rifinha e Lista misteriosa:</strong> até a loja encerrar e limpar a dinâmica.</li>
        </ul>
      </Secao>

      <Secao titulo="O que fica no seu aparelho">
        <p>
          O navegador guarda o seu carrinho e informações do último pedido ou da reserva, para você não perder o que estava fazendo.
          Você pode apagar tudo limpando os dados do site no navegador.
        </p>
      </Secao>

      <Secao titulo="Seus direitos">
        <p>
          Você pode pedir a confirmação de que tratamos os seus dados, o acesso a eles, a correção, a exclusão, a portabilidade e
          informações sobre o compartilhamento. Alguns dados podem precisar ser mantidos por obrigação legal. Se não ficar
          satisfeito com a resposta, você pode procurar a Autoridade Nacional de Proteção de Dados (ANPD).
        </p>
      </Secao>

      <Secao titulo="Fale com a loja">
        <p>
          Para qualquer pedido sobre os seus dados, fale com a {NOME_LOJA}
          {whatsapp
            ? <> pelo <a href={waLink(whatsapp, 'Olá! Tenho um pedido sobre os meus dados pessoais.')} target="_blank" rel="noreferrer" className="text-cyan-300 underline underline-offset-4">WhatsApp</a>.</>
            : ' pelo WhatsApp de atendimento.'}
          {' '}Podemos confirmar a sua identidade antes de atender ao pedido.
        </p>
      </Secao>
    </article>
  )
}
