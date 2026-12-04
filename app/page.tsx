import { AssinaturaStory } from '@/componentes/AssinaturaStory'
import { DadosEstruturados } from '@/componentes/DadosEstruturados'
import { Pagina } from '@/componentes/Pagina'
import { metadadosDaPagina } from '@/lib/metadados'

export const metadata = metadadosDaPagina

export default function SinapsePagina() {
  return (
    <>
      <DadosEstruturados />
      <Pagina assinatura={<AssinaturaStory />} />
    </>
  )
}
