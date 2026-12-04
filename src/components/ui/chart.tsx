"use client";

/**
 * shadcn/ui chart primitives (ui.shadcn.com/charts), adapted to Recharts v3 and Peek's tokens.
 * A ChartConfig maps each series key to a label and colour; the container exposes the colour as
 * --color-<key> so series can use fill="var(--color-key)" and tooltips/legends stay in sync.
 */
import { createContext, useContext, useId, type ComponentProps, type ComponentType, type CSSProperties, type ReactNode } from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "@/lib/utils";

export type ChartConfig = Record<string, { label?: ReactNode; color?: string; icon?: ComponentType }>;

const ChartContext = createContext<{ config: ChartConfig } | null>(null);

function useChart() {
  const ctx = useContext(ChartContext);
  if (!ctx) throw new Error("useChart must be used within a <ChartContainer />");
  return ctx;
}

export function ChartContainer({
  id,
  className,
  children,
  config,
  ...props
}: ComponentProps<"div"> & { config: ChartConfig; children: ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"] }) {
  const uid = useId();
  const chartId = `chart-${id ?? uid.replace(/:/g, "")}`;
  const vars = Object.fromEntries(Object.entries(config).flatMap(([k, v]) => (v.color ? [[`--color-${k}`, v.color]] : []))) as CSSProperties;
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        style={vars}
        className={cn(
          "flex aspect-video justify-center text-xs",
          "[&_.recharts-cartesian-axis-tick_text]:fill-dim [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-line/70 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-line",
          "[&_.recharts-polar-grid_[stroke='#ccc']]:stroke-line [&_.recharts-radial-bar-background-sector]:fill-muted [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted/60",
          "[&_.recharts-reference-line_[stroke='#ccc']]:stroke-line [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-sector]:outline-hidden [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-surface]:outline-hidden",
          className,
        )}
        {...props}
      >
        <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

export const ChartTooltip = RechartsPrimitive.Tooltip;

interface PayloadItem {
  name?: string | number;
  dataKey?: string | number | ((obj: unknown) => unknown);
  value?: number | string | (number | string)[];
  color?: string;
  fill?: string;
  payload?: Record<string, unknown>;
}

export function ChartTooltipContent({
  active,
  payload,
  label,
  className,
  hideLabel = false,
  hideIndicator = false,
  indicator = "dot",
  labelFormatter,
  formatter,
  nameKey,
}: {
  active?: boolean;
  payload?: readonly PayloadItem[];
  label?: ReactNode;
  className?: string;
  hideLabel?: boolean;
  hideIndicator?: boolean;
  indicator?: "line" | "dot" | "dashed";
  labelFormatter?: (label: ReactNode, payload: readonly PayloadItem[]) => ReactNode;
  formatter?: (value: PayloadItem["value"], name: string, item: PayloadItem) => ReactNode;
  nameKey?: string;
}) {
  const { config } = useChart();
  if (!active || !payload?.length) return null;
  const items = payload.filter((p) => p.value != null);
  if (!items.length) return null;
  return (
    <div className={cn("grid min-w-36 gap-1.5 rounded-xl bg-card/95 px-3 py-2 text-xs neu-sm ring-1 ring-line/60 backdrop-blur", className)}>
      {!hideLabel && <div className="font-semibold text-fg">{labelFormatter ? labelFormatter(label, payload) : label}</div>}
      <div className="grid gap-1">
        {items.map((item, i) => {
          const key = String(nameKey ? item.payload?.[nameKey] : (item.dataKey ?? item.name ?? "value"));
          const cfg = config[key];
          const color = item.color ?? item.fill ?? cfg?.color;
          return (
            <div key={`${key}-${i}`} className="flex items-center gap-2">
              {!hideIndicator && (
                <span
                  className={cn("shrink-0", indicator === "dot" ? "h-2.5 w-2.5 rounded-[3px]" : indicator === "line" ? "h-3 w-1 rounded-full" : "h-0 w-3 border-t-2 border-dashed")}
                  style={indicator === "dashed" ? { borderColor: color } : { background: color }}
                  aria-hidden
                />
              )}
              {formatter ? (
                formatter(item.value, key, item)
              ) : (
                <>
                  <span className="text-dim">{cfg?.label ?? item.name}</span>
                  <span className="ml-auto pl-3 font-semibold text-fg tabular">{typeof item.value === "number" ? item.value.toLocaleString("en-IN") : String(item.value)}</span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const ChartLegend = RechartsPrimitive.Legend;

export function ChartLegendContent({ payload, className, nameKey }: { payload?: readonly { value?: unknown; dataKey?: unknown; color?: string }[]; className?: string; nameKey?: string }) {
  const { config } = useChart();
  if (!payload?.length) return null;
  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-3", className)}>
      {payload.map((item) => {
        const key = String(nameKey ?? item.dataKey ?? item.value ?? "value");
        const cfg = config[key];
        return (
          <div key={key} className="flex items-center gap-1.5 text-dim">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: item.color ?? cfg?.color }} aria-hidden />
            {cfg?.label ?? String(item.value)}
          </div>
        );
      })}
    </div>
  );
}
