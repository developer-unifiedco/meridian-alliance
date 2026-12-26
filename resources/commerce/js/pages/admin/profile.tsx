import { Head, useForm } from '@inertiajs/react';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState } from 'react';
import {
    AdminAccountField,
    adminAccountError,
    adminAccountInput,
    useAdminAccountErrorFocus,
} from '@/components/admin/admin-account-field';
import { AdminAvatar } from '@/components/admin/admin-avatar';
import PasswordInput from '@/components/password-input';
import { useInitials } from '@/hooks/use-initials';

type AdminProfile = { name: string; email: string; avatarUrl: string | null };

function ProfilePhoto({ profile }: { profile: AdminProfile }) {
    const photo = useForm({ avatar: null as File | null });
    const remove = useForm({});
    const photoForm = useAdminAccountErrorFocus(photo.errors);
    const input = useRef<HTMLInputElement>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const initials = useInitials()(profile.name);
    const busy = photo.processing || remove.processing;

    useEffect(() => {
        if (!photo.data.avatar) {
            setPreview(null);
            return;
        }

        const url = URL.createObjectURL(photo.data.avatar);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [photo.data.avatar]);

    function clearPhoto() {
        photo.setDefaults({ avatar: null });
        photo.resetAndClearErrors();
        if (input.current) input.current.value = '';
    }

    return (
        <section className="cms-panel grid gap-4" aria-labelledby="admin-photo-title">
            <h2 id="admin-photo-title">Profile photo</h2>
            <form
                ref={photoForm}
                className="flex flex-wrap items-start gap-4"
                aria-busy={busy}
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!photo.data.avatar || busy) return;
                    photo.post('/admin/profile/avatar', {
                        preserveScroll: true,
                        errorBag: 'adminAvatar',
                        onSuccess: clearPhoto,
                    });
                }}
            >
                <AdminAvatar
                    src={preview ?? profile.avatarUrl}
                    initials={initials}
                    className="grid size-20 shrink-0 place-items-center rounded-full bg-admin-selected text-xl font-semibold text-admin-on-selected"
                />
                <div className="grid min-w-0 basis-56 grow gap-3">
                    <AdminAccountField id="admin-photo" label="Choose a photo" error={photo.errors.avatar}>
                        <input
                            ref={input}
                            id="admin-photo"
                            name="avatar"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={busy}
                            className={`${adminAccountInput} py-1.5 file:mr-3 file:min-h-8 file:cursor-pointer file:rounded-lg file:border-0 file:bg-admin-selected file:px-2.5 file:text-admin-on-selected`}
                            aria-describedby="admin-photo-hint"
                            {...adminAccountError('admin-photo', photo.errors.avatar)}
                            onChange={(event) => {
                                photo.setData('avatar', event.target.files?.[0] ?? null);
                                photo.clearErrors('avatar');
                            }}
                        />
                        <p id="admin-photo-hint" className="text-sm text-admin-muted">JPG, PNG, or WebP. Up to 2 MB and 2,400 pixels per side.</p>
                    </AdminAccountField>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button type="submit" className="cms-primary min-h-11!" disabled={busy || !photo.data.avatar}>
                            {photo.processing ? 'Uploading…' : 'Upload photo'}
                        </Button>
                        {profile.avatarUrl && (
                            <Button
                                type="button"
                                className="cms-button min-h-11!"
                                disabled={busy}
                                onClick={() => remove.delete('/admin/profile/avatar', {
                                    preserveScroll: true,
                                    onSuccess: () => {
                                        clearPhoto();
                                        requestAnimationFrame(() => input.current?.focus());
                                    },
                                })}
                            >
                                {remove.processing ? 'Removing…' : 'Remove photo'}
                            </Button>
                        )}
                    </div>
                </div>
            </form>
        </section>
    );
}

export default function Profile({ profile, status }: { profile: AdminProfile; status: string | null }) {
    const details = useForm({ name: profile.name, email: profile.email, current_password: '' });
    const password = useForm({ current_password: '', password: '', password_confirmation: '' });
    const detailsForm = useAdminAccountErrorFocus(details.errors);
    const passwordForm = useAdminAccountErrorFocus(password.errors);
    const changingEmail = details.data.email.trim().toLowerCase() !== profile.email;

    return (
        <div className="cms-admin mx-auto w-full max-w-4xl">
            <Head title="My profile" />
            <header className="cms-toolbar"><h1>My profile</h1></header>
            <p role="status" className="text-sm font-medium text-admin-ink empty:sr-only">{status}</p>
            <ProfilePhoto profile={profile} />
            <section className="cms-panel grid gap-4" aria-labelledby="admin-details-title">
                <h2 id="admin-details-title">Profile details</h2>
                <form
                    ref={detailsForm}
                    className="grid gap-4"
                    aria-busy={details.processing}
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (details.processing) return;
                        details.patch('/admin/profile', {
                            preserveScroll: true,
                            errorBag: 'adminDetails',
                            onSuccess: ({ props }) => {
                                const { name, email } = props.profile as AdminProfile;
                                const saved = { name, email, current_password: '' };
                                details.setData(saved);
                                details.setDefaults(saved);
                            },
                        });
                    }}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <AdminAccountField id="admin-profile-name" label="Name" error={details.errors.name}>
                            <input
                                id="admin-profile-name" name="name" autoComplete="name" required maxLength={120}
                                className={adminAccountInput} value={details.data.name}
                                onChange={(event) => details.setData('name', event.target.value)}
                                {...adminAccountError('admin-profile-name', details.errors.name)}
                            />
                        </AdminAccountField>
                        <AdminAccountField id="admin-profile-email" label="Email address" error={details.errors.email}>
                            <input
                                id="admin-profile-email" name="email" type="email" autoComplete="username" required maxLength={255}
                                spellCheck={false} className={adminAccountInput} value={details.data.email}
                                onChange={(event) => {
                                    details.setData('email', event.target.value);
                                    if (event.target.value.trim().toLowerCase() === profile.email) {
                                        details.setData('current_password', '');
                                        details.clearErrors('current_password');
                                    }
                                }}
                                {...adminAccountError('admin-profile-email', details.errors.email)}
                            />
                        </AdminAccountField>
                    </div>
                    {(changingEmail || details.errors.current_password) && (
                        <AdminAccountField id="admin-email-password" label="Confirm your current password" error={details.errors.current_password}>
                            <PasswordInput
                                id="admin-email-password" name="current_password" autoComplete="current-password" required
                                className={`${adminAccountInput} pr-11`} value={details.data.current_password}
                                onChange={(event) => details.setData('current_password', event.target.value)}
                                {...adminAccountError('admin-email-password', details.errors.current_password)}
                            />
                        </AdminAccountField>
                    )}
                    <Button type="submit" className="cms-primary min-h-11! justify-self-start" disabled={details.processing || !details.isDirty}>
                        {details.processing ? 'Saving…' : 'Save profile details'}
                    </Button>
                </form>
            </section>
            <section className="cms-panel grid gap-4" aria-labelledby="admin-password-title">
                <h2 id="admin-password-title">Change password</h2>
                <form
                    ref={passwordForm}
                    className="grid gap-4"
                    aria-busy={password.processing}
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (password.processing) return;
                        password.put('/admin/profile/password', {
                            preserveScroll: true,
                            errorBag: 'adminPassword',
                            onSuccess: () => {
                                password.setDefaults({ current_password: '', password: '', password_confirmation: '' });
                                password.resetAndClearErrors();
                            },
                        });
                    }}
                >
                    {([
                        ['current_password', 'Current password', 'current-password'],
                        ['password', 'New password', 'new-password'],
                        ['password_confirmation', 'Confirm new password', 'new-password'],
                    ] as const).map(([name, label, autocomplete]) => (
                        <AdminAccountField key={name} id={`admin-change-${name}`} label={label} error={password.errors[name]}>
                            <PasswordInput
                                id={`admin-change-${name}`} name={name} autoComplete={autocomplete} required
                                className={`${adminAccountInput} pr-11`} value={password.data[name]}
                                onChange={(event) => password.setData(name, event.target.value)}
                                {...adminAccountError(`admin-change-${name}`, password.errors[name])}
                            />
                        </AdminAccountField>
                    ))}
                    <Button type="submit" className="cms-primary min-h-11! justify-self-start" disabled={password.processing}>
                        {password.processing ? 'Saving…' : 'Change password'}
                    </Button>
                </form>
            </section>
        </div>
    );
}
