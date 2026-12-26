export function ProductWizardSteps<Step extends string>({
    steps,
    current,
    onChange,
    disabled,
    label = 'Product steps',
}: {
    steps: readonly { id: Step; label: string }[];
    current: Step;
    onChange: (index: number) => void;
    disabled?: boolean;
    label?: string;
}) {
    return (
        <nav aria-label={label} className="shrink-0 border-b border-admin-line px-3 py-2.5 sm:px-6">
            <ol className="grid grid-flow-col auto-cols-fr gap-1 sm:gap-2">
                {steps.map(({ id, label: stepLabel }, index) => {
                    const active = id === current;
                    return (
                        <li key={id} className="min-w-0">
                            <button
                                type="button"
                                aria-current={active ? 'step' : undefined}
                                onClick={() => onChange(index)}
                                disabled={disabled}
                                className={`flex min-h-12 w-full flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-1.5 text-center text-[11px] font-medium leading-tight sm:min-h-10 sm:flex-row sm:gap-2 sm:px-2 sm:text-sm ${active ? 'bg-admin-selected font-semibold text-admin-on-selected' : 'text-admin-muted hover:bg-admin-ink/10 hover:text-admin-ink'}`}
                            >
                                <span
                                    className="text-xs tabular-nums opacity-80"
                                    aria-hidden="true"
                                >
                                    {index + 1}
                                </span>
                                <span className="min-w-0">{stepLabel}</span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}
