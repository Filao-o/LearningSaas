"use client";

/** The mobile screens' shared chrome: one column, content, a pinned action area. */
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Screen({ header, footer, children }: { header?: ReactNode; footer?: ReactNode; children: ReactNode }) {
	return (
		<div className="mx-auto flex h-dvh w-full max-w-[28rem] flex-col font-prose text-[17px]">
			<div className="flex min-h-13 items-center gap-2 px-4 py-2">{header}</div>
			<div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">{children}</div>
			{footer && <div className="flex flex-col gap-2 px-4 pt-2 pb-4">{footer}</div>}
		</div>
	);
}

export function Action({ primary, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
	return (
		<button
			type="button"
			className={cn(
				"w-full rounded-2xl border px-3 py-3.5 text-center font-semibold disabled:opacity-40",
				primary ? "border-foreground bg-foreground text-background" : "border-border bg-card text-card-foreground",
				className,
			)}
			{...props}
		/>
	);
}

/** A row of three mutually exclusive choices. */
export function Three({ labels, value, onChange }: { labels: readonly string[]; value: number | null; onChange: (index: number) => void }) {
	return (
		<div className="grid grid-cols-3 gap-2">
			{labels.map((label, index) => (
				<button
					key={label}
					type="button"
					aria-pressed={value === index}
					onClick={() => onChange(index)}
					className={cn("rounded-xl border px-1 py-2.5 text-[15px] font-semibold", value === index ? "border-foreground bg-muted" : "border-border bg-card")}
				>
					{label}
				</button>
			))}
		</div>
	);
}

export const fieldClass = "w-full rounded-xl border border-border bg-card px-3 py-3 text-[17px] outline-none focus:border-foreground";
