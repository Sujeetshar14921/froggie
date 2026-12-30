import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useAppDispatch } from '@/app/store';
import { useUpdateUserProfileMutation } from '@/features/auth/api/authApi';
import { setAuthenticatedUser } from '@/features/auth/store/authSlice';
import { showToast } from '@/features/studio/store/editorUiSlice';
import type { AuthUser } from '@/features/auth/types';
import { Button } from '@/shared/ui/Button';
import { UserAvatar } from '@/shared/ui/UserAvatar';

interface ProfileEditorCardProps {
  user: AuthUser;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface px-3 py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/60 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none';

async function resizeAvatarImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid PNG, JPG, or WebP image file.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image size must be 5 MB or smaller.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image.'));
      el.src = objectUrl;
    });

    const targetSize = 224;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable in this browser.');
    }

    const srcSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - srcSide) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - srcSide) / 2));
    ctx.drawImage(img, sx, sy, srcSide, srcSide, 0, 0, targetSize, targetSize);

    let dataUrl = canvas.toDataURL('image/webp', 0.85);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 180_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    }
    if (dataUrl.length > 200_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.68);
    }
    if (dataUrl.length > 210_000) {
      throw new Error('Image is still too large after compression. Choose a simpler photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProfileEditorCard({ user }: ProfileEditorCardProps) {
  const dispatch = useAppDispatch();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [updateProfile, { isLoading: isSaving }] = useUpdateUserProfileMutation();

  const [name, setName] = useState(user.name ?? '');
  const [avatarDraft, setAvatarDraft] = useState(user.avatarUrl ?? '');
  const [showUrlField, setShowUrlField] = useState(false);
  const [headline, setHeadline] = useState(user.profile?.headline ?? '');
  const [phone, setPhone] = useState(user.profile?.phone ?? '');
  const [location, setLocation] = useState(user.profile?.location ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(user.profile?.linkedinUrl ?? '');
  const [githubUrl, setGithubUrl] = useState(user.profile?.githubUrl ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(user.profile?.websiteUrl ?? '');
  const [bio, setBio] = useState(user.profile?.bio ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);

  const syncFromUser = (source: AuthUser) => {
    setName(source.name ?? '');
    setAvatarDraft(source.avatarUrl ?? '');
    setHeadline(source.profile?.headline ?? '');
    setPhone(source.profile?.phone ?? '');
    setLocation(source.profile?.location ?? '');
    setLinkedinUrl(source.profile?.linkedinUrl ?? '');
    setGithubUrl(source.profile?.githubUrl ?? '');
    setWebsiteUrl(source.profile?.websiteUrl ?? '');
    setBio(source.profile?.bio ?? '');
    setErrorMessage(null);
  };

  useEffect(() => {
    syncFromUser(user);
  }, [user]);

  const isDirty = useMemo(() => {
    return (
      name.trim() !== (user.name ?? '').trim() ||
      avatarDraft.trim() !== (user.avatarUrl ?? '').trim() ||
      headline.trim() !== (user.profile?.headline ?? '').trim() ||
      phone.trim() !== (user.profile?.phone ?? '').trim() ||
      location.trim() !== (user.profile?.location ?? '').trim() ||
      linkedinUrl.trim() !== (user.profile?.linkedinUrl ?? '').trim() ||
      githubUrl.trim() !== (user.profile?.githubUrl ?? '').trim() ||
      websiteUrl.trim() !== (user.profile?.websiteUrl ?? '').trim() ||
      bio.trim() !== (user.profile?.bio ?? '').trim()
    );
  }, [
    name,
    avatarDraft,
    headline,
    phone,
    location,
    linkedinUrl,
    githubUrl,
    websiteUrl,
    bio,
    user,
  ]);

  const handlePhotoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setIsProcessingPhoto(true);
    try {
      const compressed = await resizeAvatarImageToDataUrl(file);
      setAvatarDraft(compressed);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSaving || isProcessingPhoto) return;

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }

    setErrorMessage(null);
    try {
      const initialAvatar = (user.avatarUrl ?? '').trim();
      const nextAvatar = avatarDraft.trim();
      const avatarChanged = nextAvatar !== initialAvatar;

      const res = await updateProfile({
        name: cleanName,
        ...(avatarChanged ? { avatarUrl: nextAvatar ? nextAvatar : null } : {}),
        headline: headline.trim(),
        phone: phone.trim(),
        location: location.trim(),
        linkedinUrl: linkedinUrl.trim(),
        githubUrl: githubUrl.trim(),
        websiteUrl: websiteUrl.trim(),
        bio: bio.trim(),
      }).unwrap();

      dispatch(setAuthenticatedUser(res.user));
      dispatch(showToast({ message: res.message || 'Profile saved.', variant: 'success' }));
    } catch (err) {
      const msg =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to update profile right now.';
      setErrorMessage(msg);
    }
  };

  return (
    <section className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Profile Details
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
            Set your display name, photo, target role, and contact links used across Froggie and new resumes.
          </p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant capitalize">
          {user.provider} account
        </span>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
        {/* Avatar Row */}
        <div className="rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 p-3.5 flex flex-wrap items-center gap-4">
          <UserAvatar
            user={{
              name: name.trim() || user.name,
              email: user.email,
              avatarUrl: avatarDraft.trim() || undefined,
            }}
            size="lg"
            className="w-16 h-16 text-[20px]"
          />

          <div className="flex-1 min-w-[200px] flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label="Upload profile photo"
                onChange={(e) => void handlePhotoFileChange(e)}
              />
              <Button
                variant="outline"
                size="sm"
                icon="photo_camera"
                disabled={isSaving || isProcessingPhoto}
                onClick={() => fileInputRef.current?.click()}
              >
                {isProcessingPhoto ? 'Processing...' : 'Upload Photo'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon="link"
                disabled={isSaving}
                onClick={() => setShowUrlField((prev) => !prev)}
              >
                {showUrlField ? 'Hide URL' : 'Use Photo URL'}
              </Button>
              {avatarDraft.trim() ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon="delete"
                  disabled={isSaving}
                  onClick={() => {
                    setAvatarDraft('');
                    setErrorMessage(null);
                  }}
                  className="text-light-error dark:text-dark-error"
                >
                  Remove
                </Button>
              ) : null}
            </div>
            <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              PNG, JPG, or WebP (auto-cropped square). Leave empty to use Gravatar or initials.
            </p>
          </div>
        </div>

        {showUrlField ? (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-avatar-url"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Profile Photo URL
            </label>
            <input
              id="profile-avatar-url"
              type="url"
              value={avatarDraft.startsWith('data:') ? '' : avatarDraft}
              onChange={(e) => setAvatarDraft(e.target.value)}
              disabled={isSaving}
              placeholder="https://example.com/avatar.jpg"
              className={INPUT_CLASS}
            />
          </div>
        ) : null}

        {/* Core Profile Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-full-name"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Full Name <span className="text-light-error dark:text-dark-error">*</span>
            </label>
            <input
              id="profile-full-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              disabled={isSaving}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrorMessage(null);
              }}
              placeholder="Your full name"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-email-readonly"
              className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              Email Address
            </label>
            <input
              id="profile-email-readonly"
              type="email"
              readOnly
              value={user.email}
              className={`${INPUT_CLASS} opacity-70 cursor-not-allowed`}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-headline"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Target Role / Headline
            </label>
            <input
              id="profile-headline"
              type="text"
              maxLength={120}
              disabled={isSaving}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g., Full-Stack Software Engineer"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-location"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Location
            </label>
            <input
              id="profile-location"
              type="text"
              maxLength={120}
              disabled={isSaving}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Bengaluru, India"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-phone"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Phone Number
            </label>
            <input
              id="profile-phone"
              type="tel"
              maxLength={40}
              disabled={isSaving}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-website"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Portfolio / Website
            </label>
            <input
              id="profile-website"
              type="text"
              maxLength={300}
              disabled={isSaving}
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://yoursite.dev"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-linkedin"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              LinkedIn URL
            </label>
            <input
              id="profile-linkedin"
              type="text"
              maxLength={300}
              disabled={isSaving}
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://linkedin.com/in/username"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-github"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              GitHub URL
            </label>
            <input
              id="profile-github"
              type="text"
              maxLength={300}
              disabled={isSaving}
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/username"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="profile-bio"
              className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
            >
              Professional Bio / Summary
            </label>
            <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {bio.length}/500
            </span>
          </div>
          <textarea
            id="profile-bio"
            rows={3}
            maxLength={500}
            disabled={isSaving}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Brief career summary, key stack, or experience highlight..."
            className={`${INPUT_CLASS} resize-y`}
          />
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="font-body text-body-sm text-light-error dark:text-dark-error bg-light-error-container/30 dark:bg-dark-error-container/25 rounded-lg px-3 py-2"
          >
            {errorMessage}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          {isDirty ? (
            <Button
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={() => syncFromUser(user)}
            >
              Reset
            </Button>
          ) : null}
          <Button
            type="submit"
            variant="primary"
            icon="save"
            disabled={!isDirty || isSaving || isProcessingPhoto || name.trim().length < 2}
          >
            {isSaving ? 'Saving...' : 'Save Profile'}
          </Button>
        </div>
      </form>
    </section>
  );
}
