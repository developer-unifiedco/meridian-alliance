import { Head } from "@inertiajs/react";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Progress, ProgressIndicator, ProgressTrack, ProgressValue } from "@ui-sdk/react/progress";
import {
    ArrowUpRight,
    Check,
    Circle,
    CircleAlert,
    KeyRound,
    LoaderCircle,
    UserRoundPlus,
} from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type SubmitEvent } from "react";

import { AdminBrand } from "@/components/admin/admin-brand";
import "./demo-setup.css";

type Operation = "full" | "catalogue";
type StageStatus = "running" | "complete";
type FieldErrors = Record<string, string[]>;
type SetupEvent =
    | { type: "stage"; stage: string; status: StageStatus }
    | { type: "complete"; message: string }
    | { type: "error"; message: string; fields?: FieldErrors };
type Run = {
    operation: Operation;
    status: "running" | "complete" | "error" | "interrupted";
    message: string;
    stages: Partial<Record<string, StageStatus>>;
};

const responseErrors: Record<number, string> = {
    403: "Check the setup key configured for this deployment.",
    404: "Setup is disabled for this deployment.",
    419: "Your session expired. Reload this page and try again.",
    429: "Too many attempts. Wait a minute before trying again.",
};

async function readEvents(response: Response, receive: (event: SetupEvent) => void) {
    if (!response.ok || !response.body) {
        throw new Error(
            responseErrors[response.status] ??
                "Setup could not start. Check that the database migrations have run.",
        );
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    let finished = false;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += value;
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
                if (!line.trim()) continue;
                const event = JSON.parse(line) as SetupEvent;
                receive(event);
                if (event.type === "complete" || event.type === "error") {
                    finished = true;
                }
            }
        }

        if (!finished) {
            throw new Error(
                "The connection ended before setup confirmed the result. Check the demo before retrying.",
            );
        }
    } finally {
        reader.releaseLock();
    }
}

function SetupField({
    name,
    label,
    error,
    hint,
    ...input
}: ComponentProps<typeof Input> & {
    name: string;
    label: string;
    error?: string;
    hint?: string;
}) {
    return (
        <Field name={name} invalid={error ? true : undefined} className="setup-field">
            <FieldLabel>{label}</FieldLabel>
            <Input {...input} />
            {hint && <FieldDescription>{hint}</FieldDescription>}
            {error && <FieldError match>{error}</FieldError>}
        </Field>
    );
}

function stageLabel(stage: string, run: Run | null) {
    if (stage === "admin" && run?.operation === "catalogue") return "Skipped";

    const state = run?.stages[stage];
    if (!state) return "Pending";
    if (run?.status === "error") return state === "running" ? "Failed" : "Rolled back";
    if (run?.status === "interrupted") return "Unconfirmed";
    if (state === "running") return "In progress";
    return run?.status === "complete" ? "Done" : "Prepared";
}

function SetupProgress({ stages, run }: { stages: Record<string, string>; run: Run | null }) {
    const entries = Object.entries(stages);
    const total = entries.length - (run?.operation === "catalogue" ? 1 : 0);
    const prepared = Object.values(run?.stages ?? {}).filter(
        (stage) => stage === "complete",
    ).length;
    const progress =
        run?.status === "complete"
            ? 100
            : run?.status === "running"
              ? Math.min(99, Math.round((100 * prepared) / total))
              : 0;

    return (
        <section
            className="setup-console"
            aria-labelledby="setup-progress-title"
            data-status={run?.status}
        >
            <div className="setup-console-header">
                <h2 id="setup-progress-title" tabIndex={-1}>
                    Setup progress
                </h2>
                <Progress
                    value={progress}
                    aria-label="Overall setup progress"
                    className="setup-progress"
                >
                    <ProgressTrack className="setup-progress-track">
                        <ProgressIndicator className="setup-progress-fill" />
                    </ProgressTrack>
                    <ProgressValue className="setup-progress-value" />
                </Progress>
                <p className="setup-task-status" role="status">
                    {run?.message ?? "Ready to start."}
                </p>
            </div>
            <ol className="setup-stage-list">
                {entries.map(([stage, label]) => {
                    const status = stageLabel(stage, run);
                    const Icon =
                        status === "Done" || status === "Prepared"
                            ? Check
                            : status === "In progress"
                              ? LoaderCircle
                              : status === "Failed" || status === "Unconfirmed"
                                ? CircleAlert
                                : Circle;

                    return (
                        <li key={stage} data-stage-status={status}>
                            <Icon
                                size={16}
                                aria-hidden="true"
                                className={status === "In progress" ? "setup-spinner" : undefined}
                            />
                            <span>{label}</span>
                            <span className="setup-stage-status">{status}</span>
                        </li>
                    );
                })}
            </ol>
            {run?.status === "complete" && (
                <div className="setup-console-footer">
                    <a href="/products">
                        Open storefront <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                </div>
            )}
        </section>
    );
}

export default function DemoSetup({
    csrfToken,
    runUrl,
    stages,
}: {
    csrfToken: string;
    runUrl: string;
    stages: Record<string, string>;
}) {
    const [run, setRun] = useState<Run | null>(null);
    const [errors, setErrors] = useState<FieldErrors>({});
    const inFlight = useRef(false);
    const active = run?.status === "running";

    useEffect(() => {
        if (!active) return;

        const preventExit = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", preventExit);
        return () => window.removeEventListener("beforeunload", preventExit);
    }, [active]);

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (inFlight.current) return;

        const form = event.currentTarget;
        const formData = new FormData(form);
        const operation: Operation =
            event.nativeEvent.submitter?.getAttribute("value") === "catalogue"
                ? "catalogue"
                : "full";
        const setupKey = formData.get("setup_key");

        function focusField(name: string) {
            (form.elements.namedItem(name) as HTMLInputElement | null)?.focus();
        }

        if (!setupKey) {
            setErrors({ setup_key: ["Enter the deployment setup key."] });
            focusField("setup_key");
            return;
        }

        function update(patch: Partial<Run>) {
            setRun((previous) => previous && { ...previous, ...patch });
        }

        let fieldsToFocus: FieldErrors = {};
        inFlight.current = true;
        setErrors({});
        setRun({
            operation,
            status: "running",
            stages: {},
            message: "Connecting to the deployment…",
        });
        document.getElementById("setup-progress-title")?.focus();

        try {
            const response = await fetch(runUrl, {
                method: "POST",
                headers: {
                    Accept: "application/json, application/x-ndjson",
                    "Content-Type": "application/json",
                    "X-CSRF-TOKEN": csrfToken,
                },
                body: JSON.stringify({
                    operation,
                    setup_key: setupKey,
                    ...(operation === "full"
                        ? {
                              name: formData.get("name"),
                              email: formData.get("email"),
                              password: formData.get("password"),
                              password_confirmation: formData.get("password_confirmation"),
                          }
                        : {}),
                }),
            });
            if (response.status === 403) {
                fieldsToFocus = { setup_key: [responseErrors[403]] };
                setErrors(fieldsToFocus);
            }

            try {
                await readEvents(response, (event) => {
                    switch (event.type) {
                        case "stage":
                            setRun(
                                (previous) =>
                                    previous && {
                                        ...previous,
                                        message:
                                            event.status === "running"
                                                ? `Working on ${stages[event.stage].toLowerCase()}…`
                                                : "Saving setup changes…",
                                        stages: { ...previous.stages, [event.stage]: event.status },
                                    },
                            );
                            break;
                        case "complete":
                            update({ status: "complete", message: event.message });
                            for (const name of ["setup_key", "password", "password_confirmation"]) {
                                const input = form.elements.namedItem(
                                    name,
                                ) as HTMLInputElement | null;
                                if (input) input.value = "";
                            }
                            break;
                        case "error":
                            update({ status: "error", message: event.message });
                            fieldsToFocus = event.fields ?? {};
                            setErrors(fieldsToFocus);
                            break;
                    }
                });
            } catch (error) {
                update({
                    status: response.ok ? "interrupted" : "error",
                    message:
                        error instanceof Error && !(error instanceof SyntaxError)
                            ? error.message
                            : "The deployment returned an unreadable response. Check the demo before retrying.",
                });
            }
        } catch {
            update({
                status: "interrupted",
                message:
                    "Could not reach the deployment. Check the connection and the demo before retrying.",
            });
        } finally {
            inFlight.current = false;
            const firstError = Object.keys(fieldsToFocus)[0];
            if (firstError) requestAnimationFrame(() => focusField(firstError));
        }
    }

    return (
        <div className="demo-setup">
            <Head title="Demo setup">
                <meta name="theme-color" content="#f5f1ed" />
            </Head>
            <a href="#setup-main" className="setup-skip">
                Skip to setup
            </a>
            <header className="setup-header">
                <div className="setup-wrap setup-header-inner">
                    <div translate="no">
                        <AdminBrand />
                    </div>
                    <a href="/admin/login" className="setup-login">
                        Staff sign in <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                </div>
            </header>
            <main id="setup-main" tabIndex={-1} className="setup-wrap setup-main">
                <div className="setup-intro">
                    <h1>Demo setup</h1>
                    <p>
                        Prepare the Meridian storefront for Qatar and the UAE and create an
                        administrator account.
                    </p>
                </div>
                <div className="setup-layout">
                    <form className="setup-form" method="post" action={runUrl} onSubmit={submit}>
                        <div className="setup-key">
                            <KeyRound size={20} aria-hidden="true" />
                            <SetupField
                                name="setup_key"
                                label="Deployment setup key"
                                type="password"
                                required
                                autoComplete="off"
                                spellCheck={false}
                                readOnly={active}
                                error={errors.setup_key?.[0]}
                            />
                        </div>
                        <section aria-labelledby="setup-admin-title" className="setup-task">
                            <div className="setup-task-heading">
                                <span className="setup-icon">
                                    <UserRoundPlus size={19} aria-hidden="true" />
                                </span>
                                <div>
                                    <h2 id="setup-admin-title">Administrator account</h2>
                                    <p>Use this email to sign in to the admin panel.</p>
                                </div>
                            </div>
                            <div className="setup-fields">
                                <SetupField
                                    name="name"
                                    label="Display name"
                                    autoComplete="name"
                                    required
                                    maxLength={120}
                                    readOnly={active}
                                    error={errors.name?.[0]}
                                />
                                <SetupField
                                    name="email"
                                    label="Email address"
                                    type="email"
                                    autoComplete="username"
                                    required
                                    maxLength={255}
                                    spellCheck={false}
                                    readOnly={active}
                                    error={errors.email?.[0]}
                                />
                                <SetupField
                                    name="password"
                                    label="Password"
                                    type="password"
                                    autoComplete="new-password"
                                    required
                                    minLength={12}
                                    hint="At least 12 characters."
                                    readOnly={active}
                                    error={errors.password?.[0]}
                                />
                                <SetupField
                                    name="password_confirmation"
                                    label="Confirm password"
                                    type="password"
                                    autoComplete="new-password"
                                    required
                                    minLength={12}
                                    readOnly={active}
                                    error={errors.password_confirmation?.[0]}
                                />
                            </div>
                            <Button
                                type="submit"
                                value="full"
                                className="setup-button"
                                disabled={active}
                                focusableWhenDisabled
                                data-agent-confirm="Create an administrator and prepare the demo storefront."
                            >
                                {active && run.operation === "full" && (
                                    <LoaderCircle
                                        size={16}
                                        className="setup-spinner"
                                        aria-hidden="true"
                                    />
                                )}
                                {active && run.operation === "full"
                                    ? "Setting up demo…"
                                    : "Set up demo"}
                            </Button>
                        </section>
                        <section
                            aria-labelledby="setup-storefront-title"
                            className="setup-task setup-storefront"
                        >
                            <div>
                                <h2 id="setup-storefront-title">Already have an administrator?</h2>
                                <p>Load the demo storefront using your existing account.</p>
                            </div>
                            <Button
                                type="submit"
                                value="catalogue"
                                formNoValidate
                                className="setup-button setup-button-secondary"
                                disabled={active}
                                focusableWhenDisabled
                                data-agent-confirm="Seed the demo storefront in this deployment."
                            >
                                {active && run.operation === "catalogue" && (
                                    <LoaderCircle
                                        size={16}
                                        className="setup-spinner"
                                        aria-hidden="true"
                                    />
                                )}
                                {active && run.operation === "catalogue"
                                    ? "Seeding storefront…"
                                    : "Seed storefront only"}
                            </Button>
                        </section>
                    </form>
                    <SetupProgress stages={stages} run={run} />
                </div>
            </main>
        </div>
    );
}
