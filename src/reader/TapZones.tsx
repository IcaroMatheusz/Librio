import { tapZones, type TapLayout } from "@shared/tapZones";

const names = { "-1": "Voltar", "1": "Avançar", menu: "Menu" } as const;
const colors = {
  "-1": "bg-[#a685ff]/35",
  "1": "bg-[#7008e7]/45",
  menu: "bg-[#fee685]/20",
} as const;

/** Desenha onde cada toque leva, por cima da página e sem receber cliques. */
export function TapZonesPreview({ layout, inverted, rtl }: { layout: TapLayout; inverted: boolean; rtl: boolean }) {
  return (
    <div aria-hidden="true" className="balloon-shade pointer-events-none absolute inset-0 z-10">
      {tapZones(layout, inverted, rtl).map((zone, index) => {
        const key = String(zone.action) as keyof typeof names;
        return (
          <div
            key={index}
            className={`absolute flex items-center justify-center border border-white/20 text-sm font-bold text-white [text-shadow:0_1px_4px_rgb(0_0_0/0.8)] ${colors[key]}`}
            style={{
              left: `${zone.x * 100}%`,
              top: `${zone.y * 100}%`,
              width: `${zone.width * 100}%`,
              height: `${zone.height * 100}%`,
            }}
          >
            {names[key]}
          </div>
        );
      })}
    </div>
  );
}
