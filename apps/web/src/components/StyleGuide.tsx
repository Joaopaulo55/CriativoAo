import type { ReactNode } from 'react';
import { LuLibrary } from 'react-icons/lu';
import { palette } from '@criativoao/shared/design';
import { Alert, EmptyState, Skeleton, Spinner } from '@/components/ui/Feedback';
import { Avatar, Badge, Card } from '@/components/ui/Display';
import { Button } from '@/components/ui/Button';
import { AccountTypePicker, PasswordField, TextField } from '@/components/ui/Fields';
import { Logo } from '@/components/ui/Logo';

const SWATCH_ORDER = ['terracota', 'dourado', 'verde', 'marfim', 'grafite'] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-4"><h2 className="border-b border-border pb-2 text-2xl font-semibold">{title}</h2>{children}</section>;
}

/** Conteúdo de EXEMPLO (rótulos "Exemplo"): serve só para rever a identidade; não existe em produção. */
export function StyleGuide() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-4 py-10">
      <header><h1 className="text-4xl font-semibold">Guia de estilo</h1><p className="mt-2 text-ink-muted">Página de desenvolvimento. Use o botão de tema ou o tema do sistema para ver claro e escuro; acrescente data-app="crao" a um contentor para ver a identidade do estúdio.</p></header>
      <Section title="Logótipos"><div className="flex flex-wrap gap-8"><Logo app="criativoao" /><Logo app="crao" /></div></Section>
      <Section title="Paleta">
        <div className="space-y-4">
          {SWATCH_ORDER.map((name) => (
            <div key={name}><p className="mb-1 text-sm font-medium capitalize">{name}</p>
              <ul className="flex flex-wrap gap-2">{Object.entries(palette[name]).map(([step, hex]) => <li key={step} className="w-16"><span className="block h-10 rounded-lg border border-border" style={{ backgroundColor: hex }} /><span className="mt-1 block text-xs text-ink-muted">{step}</span></li>)}</ul>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Botões"><div className="flex flex-wrap items-center gap-3"><Button>Principal</Button><Button variant="secondary">Secundário</Button><Button variant="ghost">Discreto</Button><Button variant="danger">Perigo</Button><Button loading>A guardar</Button><Button disabled>Desativado</Button></div></Section>
      <Section title="Campos">
        <div className="grid gap-5 md:grid-cols-2">
          <TextField id="g-nome" label="Nome" hint="Texto de ajuda." required />
          <TextField id="g-erro" label="Com erro" defaultValue="valor inválido" error="Mensagem de erro clara." />
          <PasswordField id="g-pw" label="Password" autoComplete="new-password" />
          <div className="md:col-span-2"><AccountTypePicker value="author" onChange={() => undefined} /></div>
        </div>
      </Section>
      <Section title="Avisos"><div className="space-y-3"><Alert tone="info" title="Informação">Mensagem informativa.</Alert><Alert tone="success" title="Sucesso">Ação concluída.</Alert><Alert tone="warning" title="Atenção">Verifique antes de continuar.</Alert><Alert tone="error" title="Erro">Algo correu mal.</Alert></div></Section>
      <Section title="Estados"><div className="grid gap-5 md:grid-cols-2"><EmptyState icon={LuLibrary} title="Estado vazio">Descrição do que falta e porquê.</EmptyState><Card><div className="flex items-center gap-3"><Spinner /><span>A carregar</span></div><div className="mt-4 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/2" /></div></Card></div></Section>
      <Section title="Distintivos e avatares"><div className="flex flex-wrap items-center gap-3"><Badge>Neutro</Badge><Badge tone="primary">Leitor</Badge><Badge tone="gold">Escritor</Badge><Avatar name="Exemplo Nome" size="sm" /><Avatar name="Exemplo Nome" /><Avatar name="Exemplo Nome" size="lg" /></div></Section>
    </div>
  );
}
