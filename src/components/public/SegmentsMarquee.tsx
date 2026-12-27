import { useState } from 'react';
import { SegmentIcon } from '@/src/components/layout/SegmentIcon';
import { SEGMENT_REGISTRY } from '@/src/segments/registry';
import type { SegmentSlug } from '@/src/types/domain';

interface SegmentsMarqueeProps {
  onSelectSegment: (slug: SegmentSlug) => void;
}

export function SegmentsMarquee({ onSelectSegment }: SegmentsMarqueeProps) {
  const [paused, setPaused] = useState(false);

  return (
    <section
      id="segmentos"
      aria-label="12 tipos de negócio atendidos"
      className="border-y border-[#262A33] bg-[#0B0C0F] py-7 sm:py-10 overflow-hidden"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
        <p className="text-center text-sm text-[#B5BAC4]">
          Feito para <span className="font-semibold text-[#F4F4F5]">12</span> tipos de pequeno negócio. Toque para pausar ou escolher o seu.
        </p>
      </div>

      <div
        className="pub-marquee relative mt-4 sm:mt-6 w-full overflow-hidden"
        data-paused={paused ? 'true' : 'false'}
        onTouchStart={() => setPaused((prev) => !prev)}
      >
        {/* Máscaras laterais para entrada e saída suaves */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 sm:w-24 bg-gradient-to-r from-[#0B0C0F] to-transparent"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 sm:w-24 bg-gradient-to-l from-[#0B0C0F] to-transparent"
          aria-hidden="true"
        />

        <div className="pub-marquee-track gap-3 px-3 sm:gap-4">
          {[0, 1].map((dupIndex) => (
            <div
              key={dupIndex}
              aria-hidden={dupIndex === 1 ? true : undefined}
              className="flex shrink-0 items-center gap-3 sm:gap-4"
            >
              {SEGMENT_REGISTRY.map((segment) => (
                <button
                  key={`${dupIndex}-${segment.slug}`}
                  type="button"
                  tabIndex={dupIndex === 1 ? -1 : undefined}
                  onClick={() => onSelectSegment(segment.slug)}
                  className="inline-flex h-11 shrink-0 items-center gap-2.5 rounded-lg border border-[#262A33] bg-[#14161B] px-4 text-sm font-medium text-[#F4F4F5] transition-colors duration-150 hover:border-[#B5BAC4] hover:bg-[#262A33]/60 whitespace-nowrap cursor-pointer"
                >
                  <SegmentIcon iconKey={segment.iconKey} className="h-4 w-4 text-[#9DB38F]" />
                  <span>{segment.name}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
