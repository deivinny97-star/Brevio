import { CalendarDays, Check, Package, ShoppingBag, TrendingUp } from 'lucide-react';
import { cn } from '@/src/lib/cn';

export type PhoneScreenKey = 'overview' | 'agenda' | 'venda' | 'estoque' | 'relatorio';

interface PhoneMockup3DProps {
  screen: PhoneScreenKey;
  flat?: boolean;
  className?: string;
}

function ScreenOverview() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] text-[#B5BAC4]">Resumo de hoje</p>
          <p className="text-sm font-semibold text-[#F4F4F5]">Barbearia Central</p>
        </div>
        <span className="rounded-md border border-[#262A33] bg-[#0B0C0F] px-2 py-1 text-[10px] font-medium text-[#9DB38F]">
          Aberto
        </span>
      </div>

      {/* Agenda do dia */}
      <div className="rounded-lg border border-[#262A33] bg-[#0B0C0F] p-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#B5BAC4]">
            <CalendarDays className="h-3.5 w-3.5 text-[#9DB38F]" aria-hidden="true" />
            Agenda do dia
          </span>
          <span className="text-[11px] tabular-nums text-[#F4F4F5]">8 horários</span>
        </div>
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between border-t border-[#262A33] pt-2 text-[11px]">
            <span className="text-[#F4F4F5]">14:00 · Rafael M.</span>
            <span className="text-[#9DB38F]">Confirmado</span>
          </div>
          <div className="flex items-center justify-between border-t border-[#262A33] pt-2 text-[11px]">
            <span className="text-[#F4F4F5]">15:00 · Lucas P.</span>
            <span className="text-[#B5BAC4]">Corte e barba</span>
          </div>
        </div>
      </div>

      {/* Venda recente */}
      <div className="rounded-lg border border-[#262A33] bg-[#0B0C0F] p-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#B5BAC4]">
            <ShoppingBag className="h-3.5 w-3.5 text-[#9DB38F]" aria-hidden="true" />
            Última venda
          </span>
          <span className="text-xs font-semibold tabular-nums text-[#F4F4F5]">R$ 135,00</span>
        </div>
        <p className="mt-1.5 text-[11px] text-[#B5BAC4]">Corte + pomada modeladora · Pix</p>
      </div>

      {/* Estoque baixo */}
      <div className="rounded-lg border border-[#262A33] bg-[#0B0C0F] p-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#B5BAC4]">
            <Package className="h-3.5 w-3.5 text-[#9DB38F]" aria-hidden="true" />
            Estoque baixo
          </span>
          <span className="text-[11px] tabular-nums text-[#9DB38F]">2 itens</span>
        </div>
        <p className="mt-1.5 text-[11px] text-[#B5BAC4]">Pomada fosca · restam 3 un.</p>
      </div>
    </div>
  );
}

function ScreenAgenda() {
  const slots = [
    { time: '09:30', client: 'Mariana Souza', service: 'Corte e escova', status: 'Concluído' },
    { time: '11:00', client: 'João Ferreira', service: 'Barba completa', status: 'Confirmado' },
    { time: '14:00', client: 'Camila Rocha', service: 'Hidratação', status: 'Confirmado' },
    { time: '16:30', client: 'Horário livre', service: 'Disponível para reserva', status: 'Livre' },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] text-[#B5BAC4]">Agenda</p>
          <p className="text-sm font-semibold text-[#F4F4F5]">Terça, 14 de abr.</p>
        </div>
        <span className="text-[11px] tabular-nums text-[#9DB38F]">3/4 ocup.</span>
      </div>
      <div className="space-y-2">
        {slots.map((slot) => (
          <div
            key={slot.time}
            className="flex items-center justify-between gap-2 rounded-lg border border-[#262A33] bg-[#0B0C0F] px-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#F4F4F5] truncate">
                <span className="tabular-nums text-[#B5BAC4]">{slot.time}</span> · {slot.client}
              </p>
              <p className="text-[10px] text-[#B5BAC4] truncate">{slot.service}</p>
            </div>
            <span
              className={cn(
                'shrink-0 text-[10px] font-medium',
                slot.status === 'Confirmado' || slot.status === 'Concluído'
                  ? 'text-[#9DB38F]'
                  : 'text-[#B5BAC4]'
              )}
            >
              {slot.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScreenVenda() {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-[11px] text-[#B5BAC4]">Balcão</p>
        <p className="text-sm font-semibold text-[#F4F4F5]">Nova venda · #204</p>
      </div>
      <div className="rounded-lg border border-[#262A33] bg-[#0B0C0F] divide-y divide-[#262A33]">
        <div className="flex items-center justify-between px-3 py-2.5 text-[11px]">
          <span className="text-[#F4F4F5]">1x Camiseta algodão M</span>
          <span className="tabular-nums text-[#B5BAC4]">R$ 89,90</span>
        </div>
        <div className="flex items-center justify-between px-3 py-2.5 text-[11px]">
          <span className="text-[#F4F4F5]">2x Meia cano curto</span>
          <span className="tabular-nums text-[#B5BAC4]">R$ 38,00</span>
        </div>
        <div className="flex items-center justify-between px-3 py-2.5 text-xs font-semibold">
          <span className="text-[#F4F4F5]">Total</span>
          <span className="tabular-nums text-[#F4F4F5]">R$ 127,90</span>
        </div>
      </div>
      <div className="flex items-center justify-between rounded-lg border border-[#262A33] bg-[#0B0C0F] px-3 py-2.5 text-[11px]">
        <span className="text-[#B5BAC4]">Pagamento</span>
        <span className="font-medium text-[#9DB38F]">Pix</span>
      </div>
      <div className="flex h-10 items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] text-xs font-semibold text-[#0B0C0F]">
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        Registrar venda
      </div>
    </div>
  );
}

function ScreenEstoque() {
  const items = [
    { name: 'Pomada modeladora', qty: '3 un.', min: 'mín. 6', low: true },
    { name: 'Óleo para barba 30ml', qty: '14 un.', min: 'mín. 5', low: false },
    { name: 'Shampoo neutro 1L', qty: '2 un.', min: 'mín. 4', low: true },
    { name: 'Toalha descartável', qty: '48 un.', min: 'mín. 15', low: false },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] text-[#B5BAC4]">Estoque</p>
          <p className="text-sm font-semibold text-[#F4F4F5]">Saldo atualizado</p>
        </div>
        <span className="text-[11px] font-medium text-[#9DB38F]">2 alertas</span>
      </div>
      <div className="space-y-2">
        {items.map((item) => (
          <div
            key={item.name}
            className="flex items-center justify-between gap-2 rounded-lg border border-[#262A33] bg-[#0B0C0F] px-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#F4F4F5] truncate">{item.name}</p>
              <p className="text-[10px] text-[#B5BAC4]">{item.min}</p>
            </div>
            <span
              className={cn(
                'shrink-0 text-[11px] font-medium tabular-nums',
                item.low ? 'text-[#9DB38F]' : 'text-[#F4F4F5]'
              )}
            >
              {item.qty}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScreenRelatorio() {
  const bars = [42, 58, 50, 74, 68, 92, 80];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] text-[#B5BAC4]">Relatório semanal</p>
          <p className="text-sm font-semibold text-[#F4F4F5]">Últimos 7 dias</p>
        </div>
        <TrendingUp className="h-4 w-4 text-[#9DB38F]" aria-hidden="true" />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-[#262A33] bg-[#0B0C0F] p-2.5">
          <p className="text-[10px] text-[#B5BAC4]">Entradas</p>
          <p className="mt-1 text-xs font-semibold tabular-nums text-[#F4F4F5]">R$ 4.820,00</p>
        </div>
        <div className="rounded-lg border border-[#262A33] bg-[#0B0C0F] p-2.5">
          <p className="text-[10px] text-[#B5BAC4]">Atendimentos</p>
          <p className="mt-1 text-xs font-semibold tabular-nums text-[#9DB38F]">38</p>
        </div>
      </div>

      <div className="rounded-lg border border-[#262A33] bg-[#0B0C0F] p-3">
        <div className="flex h-24 items-end justify-between gap-2">
          {bars.map((height, idx) => (
            <div
              key={idx}
              className={cn(
                'flex-1 rounded-t-sm',
                idx === 5 ? 'bg-[#9DB38F]' : 'bg-[#F4F4F5]/75'
              )}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-[#B5BAC4]">
          <span>Seg</span>
          <span>Ter</span>
          <span>Qua</span>
          <span>Qui</span>
          <span>Sex</span>
          <span>Sáb</span>
          <span>Dom</span>
        </div>
      </div>
    </div>
  );
}

const SCREEN_LABEL: Record<PhoneScreenKey, string> = {
  overview: 'Painel ilustrativo',
  agenda: 'Agenda',
  venda: 'Venda',
  estoque: 'Estoque',
  relatorio: 'Relatório',
};

export function PhoneMockup3D({ screen, flat = false, className }: PhoneMockup3DProps) {
  return (
    <div
      className={cn(
        'relative mx-auto w-full',
        flat ? 'max-w-[276px]' : 'max-w-[292px] sm:max-w-[308px]',
        className
      )}
      style={flat ? undefined : { perspective: '1200px' }}
    >
      <div
        className={cn(
          'relative border border-[#262A33] bg-[#14161B] shadow-[0_24px_60px_rgba(0,0,0,0.65)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]',
          flat
            ? 'rounded-[26px] p-1.5'
            : 'rounded-[38px] p-2.5 min-[480px]:[transform:rotateY(-11deg)_rotateX(5deg)] hover:[transform:rotateY(-3deg)_rotateX(2deg)]'
        )}
      >
        {/* Reflexo metálico sutil na borda superior */}
        <div
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-[#F4F4F5]/60 to-transparent"
          aria-hidden="true"
        />

        {/* Tela interna */}
        <div
          className={cn(
            'relative overflow-hidden border border-[#262A33] bg-[#14161B]',
            flat ? 'rounded-[20px] px-3.5 pb-3 pt-2.5' : 'rounded-[29px] px-4 pb-5 pt-3'
          )}
        >
          {/* Topo discreto do aparelho */}
          <div className={cn('flex items-center justify-between text-[10px] text-[#B5BAC4]', flat ? 'mb-2.5' : 'mb-4')}>
            <span className="font-medium tabular-nums">09:41</span>
            <span className="h-3 w-12 rounded-full bg-[#0B0C0F] border border-[#262A33]" aria-hidden="true" />
            <span className="font-medium tracking-[0.04em] text-[#F4F4F5]">BREVIO</span>
          </div>

          <div key={screen} className={cn('pub-screen-enter', flat ? 'min-h-0' : 'min-h-[296px]')}>
            {screen === 'overview' && <ScreenOverview />}
            {screen === 'agenda' && <ScreenAgenda />}
            {screen === 'venda' && <ScreenVenda />}
            {screen === 'estoque' && <ScreenEstoque />}
            {screen === 'relatorio' && <ScreenRelatorio />}
          </div>

          <p className={cn('border-t border-[#262A33] text-center text-[10px] text-[#B5BAC4]', flat ? 'mt-2.5 pt-2' : 'mt-4 pt-2.5')}>
            {SCREEN_LABEL[screen]} · dados ilustrativos
          </p>
        </div>
      </div>
    </div>
  );
}
