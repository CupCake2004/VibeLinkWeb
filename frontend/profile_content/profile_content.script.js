// frontend/profile_content/profile_content.script.js

import {
    auth,
    db,
    storage
} from '../login/firebase-config.js';

import {
    onAuthStateChanged,
    updateProfile
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';

import {
    doc,
    getDoc,
    serverTimestamp,
    writeBatch
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    deleteObject,
    getDownloadURL,
    ref,
    uploadBytes
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js';


const DEFAULT_AVATAR =
    '../assets/default_avatar.png';

const MAX_AVATAR_SIZE =
    5 * 1024 * 1024;

const ALLOWED_AVATAR_TYPES =
    new Set([
        'image/jpeg',
        'image/png',
        'image/webp'
    ]);

const ALLOWED_GENDERS =
    new Set([
        'unspecified',
        'male',
        'female',
        'other'
    ]);


const EditProfilePage = {
    root: null,
    form: null,
    saveButton: null,
    saveButtonCopy: null,
    saveStatus: null,
    saveStatusCopy: null,
    avatarButton: null,
    changePhotoButton: null,
    fileInput: null,
    avatarImage: null,
    completionValue: null,
    completionProgress: null,
    completionFill: null,
    feedback: null,
    feedbackMessage: null,
    retryButton: null,
    toast: null,
    toastIcon: null,
    toastTitle: null,
    toastMessage: null,
    toastClose: null,
    announcer: null,
    nameInput: null,
    websiteInput: null,
    bioInput: null,
    bioCount: null,
    genderInput: null,
    suggestionsInput: null,
    nameError: null,
    websiteError: null,

    currentUser: null,
    originalData: null,
    selectedFile: null,
    previewObjectUrl: null,
    currentPhotoUrl: '',
    currentPhotoPath: '',

    eventController: null,
    authUnsubscribe: null,
    toastTimer: null,

    requestRevision: 0,
    isBusy: true,
    isSaving: false,


    getCopy(key) {
        const translation =
            window.LanguageProvider
                ?.getText?.(key);

        if (
            translation &&
            translation !== key
        ) {
            return translation;
        }

        const fallback =
            this.root
                ?.querySelector(
                    `[data-edit-profile-copy="${key}"]`
                )
                ?.textContent
                ?.trim();

        return fallback || key;
    },


    translatePage() {
        window.LanguageProvider
            ?.translatePage?.();

        this.root
            ?.querySelectorAll(
                '[data-i18n-aria-label]'
            )
            .forEach((element) => {
                const key =
                    element.dataset
                        .i18nAriaLabel;

                const translation =
                    this.getCopy(key);

                if (
                    translation &&
                    translation !== key
                ) {
                    element.setAttribute(
                        'aria-label',
                        translation
                    );
                }
            });
    },


    setElementCopy(
        element,
        key
    ) {
        if (!element) {
            return;
        }

        element.textContent =
            this.getCopy(key);

        element.dataset.i18n =
            key;
    },


    setStatus(
        state,
        copyKey
    ) {
        if (!this.saveStatus) {
            return;
        }

        this.saveStatus.dataset.state =
            state;

        this.setElementCopy(
            this.saveStatusCopy,
            copyKey
        );

        const icon =
            this.saveStatus.querySelector(
                'i'
            );

        if (!icon) {
            return;
        }

        const icons = {
            loading:
                'fa-solid fa-cloud',

            saved:
                'fa-solid fa-cloud-arrow-up',

            dirty:
                'fa-solid fa-pen',

            saving:
                'fa-solid fa-cloud-arrow-up'
        };

        icon.className =
            icons[state] ||
            icons.loading;
    },


    setBusy(isBusy) {
        this.isBusy =
            isBusy;

        this.root?.setAttribute(
            'aria-busy',
            String(isBusy)
        );

        this.form
            ?.querySelectorAll(
                'input, textarea, select, button'
            )
            .forEach((control) => {
                control.disabled =
                    isBusy;
            });

        if (!isBusy) {
            this.updateDirtyState();
        }
    },


    showFeedback(copyKey) {
        if (
            !this.feedback ||
            !this.feedbackMessage
        ) {
            return;
        }

        this.feedbackMessage.textContent =
            this.getCopy(copyKey);

        this.feedbackMessage.dataset.i18n =
            copyKey;

        this.feedback.hidden =
            false;
    },


    hideFeedback() {
        if (this.feedback) {
            this.feedback.hidden =
                true;
        }
    },


    hideToast() {
        if (!this.toast) {
            return;
        }

        window.clearTimeout(
            this.toastTimer
        );

        this.toastTimer =
            null;

        this.toast.classList.remove(
            'is-visible'
        );

        this.toast.setAttribute(
            'aria-hidden',
            'true'
        );
    },


    showToast(
        type,
        titleKey,
        messageKey
    ) {
        if (
            !this.toast ||
            !this.toastTitle ||
            !this.toastMessage
        ) {
            return;
        }

        window.clearTimeout(
            this.toastTimer
        );

        this.toast.dataset.type =
            type;

        this.toastTitle.textContent =
            this.getCopy(titleKey);

        this.toastMessage.textContent =
            this.getCopy(messageKey);

        const icon =
            this.toastIcon?.querySelector(
                'i'
            );

        if (icon) {
            icon.className =
                type === 'error'
                    ? 'fa-solid fa-triangle-exclamation'
                    : 'fa-solid fa-circle-check';
        }

        this.toast.classList.add(
            'is-visible'
        );

        this.toast.setAttribute(
            'aria-hidden',
            'false'
        );

        if (this.announcer) {
            this.announcer.textContent =
                `${this.toastTitle.textContent}. ${this.toastMessage.textContent}`;
        }

        this.toastTimer =
            window.setTimeout(
                () => {
                    this.hideToast();
                },
                4200
            );
    },


    clearFieldErrors() {
        if (
            this.nameInput &&
            this.nameError
        ) {
            this.nameInput.removeAttribute(
                'aria-invalid'
            );

            this.nameError.hidden =
                true;

            this.nameError.textContent =
                '';
        }

        if (
            this.websiteInput &&
            this.websiteError
        ) {
            this.websiteInput.removeAttribute(
                'aria-invalid'
            );

            this.websiteError.hidden =
                true;

            this.websiteError.textContent =
                '';
        }
    },


    showFieldError(
        input,
        errorElement,
        copyKey
    ) {
        input?.setAttribute(
            'aria-invalid',
            'true'
        );

        if (errorElement) {
            errorElement.textContent =
                this.getCopy(copyKey);

            errorElement.hidden =
                false;
        }
    },


    normalizeWebsite(value) {
        const trimmed =
            String(value || '')
                .trim();

        if (!trimmed) {
            return '';
        }

        const candidate =
            /^[a-z][a-z\d+.-]*:\/\//i
                .test(trimmed)
                ? trimmed
                : `https://${trimmed}`;

        try {
            const parsed =
                new URL(candidate);

            if (
                parsed.protocol !== 'http:' &&
                parsed.protocol !== 'https:'
            ) {
                return null;
            }

            return parsed.href;
        } catch {
            return null;
        }
    },


    getFormData() {
        const gender =
            ALLOWED_GENDERS.has(
                this.genderInput?.value
            )
                ? this.genderInput.value
                : 'unspecified';

        return {
            name:
                this.nameInput
                    ?.value
                    ?.trim() || '',

            website:
                this.websiteInput
                    ?.value
                    ?.trim() || '',

            bio:
                this.bioInput
                    ?.value
                    ?.trim() || '',

            gender,

            showSuggestions:
                this.suggestionsInput
                    ?.checked === true
        };
    },


    getComparableData() {
        return JSON.stringify({
            ...this.getFormData(),

            hasSelectedPhoto:
                Boolean(
                    this.selectedFile
                )
        });
    },


    updateDirtyState() {
        if (
            !this.originalData ||
            this.isBusy ||
            this.isSaving
        ) {
            if (this.saveButton) {
                this.saveButton.disabled =
                    true;
            }

            return;
        }

        const originalComparable =
            JSON.stringify({
                name:
                    this.originalData.name,

                website:
                    this.originalData.website,

                bio:
                    this.originalData.bio,

                gender:
                    this.originalData.gender,

                showSuggestions:
                    this.originalData
                        .showSuggestions,

                hasSelectedPhoto:
                    false
            });

        const dirty =
            this.getComparableData() !==
            originalComparable;

        if (this.saveButton) {
            this.saveButton.disabled =
                !dirty;
        }

        this.setStatus(
            dirty
                ? 'dirty'
                : 'saved',

            dirty
                ? 'edit_profile_status_unsaved'
                : 'edit_profile_status_saved'
        );
    },


    updatePreview() {
        if (this.bioCount) {
            this.bioCount.textContent =
                String(
                    this.bioInput
                        ?.value
                        ?.length || 0
                );
        }

        this.updateCompletion();
    },


    updateCompletion() {
        const data =
            this.getFormData();

        const completionItems = [
            {
                completed:
                    Boolean(
                        this.selectedFile ||
                        this.currentPhotoUrl
                    ),

                weight: 10
            },

            {
                completed:
                    Boolean(data.name),

                weight: 30
            },

            {
                completed:
                    Boolean(data.bio),

                weight: 25
            },

            {
                completed:
                    Boolean(data.website),

                weight: 15
            },

            {
                completed:
                    data.gender !==
                    'unspecified',

                weight: 20
            }
        ];

        const percentage =
            completionItems.reduce(
                (
                    total,
                    item
                ) =>
                    total +
                    (
                        item.completed
                            ? item.weight
                            : 0
                    ),
                0
            );

        if (this.completionValue) {
            this.completionValue.textContent =
                `${percentage}%`;
        }

        if (this.completionFill) {
            this.completionFill.style.width =
                `${percentage}%`;
        }

        if (this.completionProgress) {
            this.completionProgress.setAttribute(
                'aria-valuenow',
                String(percentage)
            );
        }
    },


    updateAvatarImages(source) {
        const safeSource =
            source || DEFAULT_AVATAR;

        if (this.avatarImage) {
            this.avatarImage.src =
                safeSource;
        }
    },


    revokePreviewObjectUrl() {
        if (!this.previewObjectUrl) {
            return;
        }

        URL.revokeObjectURL(
            this.previewObjectUrl
        );

        this.previewObjectUrl =
            null;
    },


    validateSelectedFile(file) {
        if (
            !file ||
            !ALLOWED_AVATAR_TYPES.has(
                file.type
            )
        ) {
            this.showToast(
                'error',
                'edit_profile_toast_error_title',
                'edit_profile_error_photo_type'
            );

            return false;
        }

        if (
            file.size <= 0 ||
            file.size > MAX_AVATAR_SIZE
        ) {
            this.showToast(
                'error',
                'edit_profile_toast_error_title',
                'edit_profile_error_photo_size'
            );

            return false;
        }

        return true;
    },


    handleSelectedFile(file) {
        if (
            !this.validateSelectedFile(file)
        ) {
            if (this.fileInput) {
                this.fileInput.value =
                    '';
            }

            return;
        }

        this.revokePreviewObjectUrl();

        this.selectedFile =
            file;

        this.previewObjectUrl =
            URL.createObjectURL(file);

        this.updateAvatarImages(
            this.previewObjectUrl
        );

        this.updatePreview();
        this.updateDirtyState();
    },


    validateForm() {
        this.clearFieldErrors();

        const data =
            this.getFormData();

        let valid =
            true;

        if (!data.name) {
            valid =
                false;

            this.showFieldError(
                this.nameInput,
                this.nameError,
                'edit_profile_error_name_required'
            );
        }

        const website =
            this.normalizeWebsite(
                data.website
            );

        if (
            data.website &&
            !website
        ) {
            valid =
                false;

            this.showFieldError(
                this.websiteInput,
                this.websiteError,
                'edit_profile_error_website'
            );
        }

        if (!valid) {
            const firstInvalid =
                this.form?.querySelector(
                    '[aria-invalid="true"]'
                );

            firstInvalid?.focus();

            return null;
        }

        return {
            ...data,

            website:
                website || ''
        };
    },


    applyCachedIdentity() {
        const cachedName =
            localStorage.getItem(
                'app_user_name'
            );

        const cachedAvatar =
            localStorage.getItem(
                'app_user_avatar'
            );

        if (
            cachedName &&
            this.nameInput
        ) {
            this.nameInput.value =
                cachedName;
        }

        if (
            cachedAvatar &&
            !cachedAvatar.includes(
                'default'
            )
        ) {
            this.currentPhotoUrl =
                cachedAvatar;

            this.updateAvatarImages(
                cachedAvatar
            );
        }

        this.updatePreview();
    },


    normalizeProfileData(
        data,
        user
    ) {
        const source =
            data &&
            typeof data === 'object'
                ? data
                : {};

        const rawGender =
            source.gender ===
                'unspectified'
                ? 'unspecified'
                : source.gender;

        const gender =
            ALLOWED_GENDERS.has(
                rawGender
            )
                ? rawGender
                : 'unspecified';

        const storedPhoto =
            typeof source.photoUrl ===
                'string'
                ? source.photoUrl
                : '';

        const authPhoto =
            typeof user?.photoURL ===
                'string'
                ? user.photoURL
                : '';

        const photoUrl =
            storedPhoto &&
            !storedPhoto.includes(
                'default'
            )
                ? storedPhoto
                : authPhoto;

        return {
            name:
                typeof source.name ===
                    'string'
                    ? source.name
                    : user?.displayName || '',

            website:
                typeof source.website ===
                    'string'
                    ? source.website
                    : '',

            bio:
                typeof source.bio ===
                    'string'
                    ? source.bio
                    : '',

            gender,

            showSuggestions:
                source.showSuggestions ===
                true,

            photoUrl,

            photoPath:
                typeof source.photoPath ===
                    'string'
                    ? source.photoPath
                    : ''
        };
    },


    applyProfileData(data) {
        if (this.nameInput) {
            this.nameInput.value =
                data.name;
        }

        if (this.websiteInput) {
            this.websiteInput.value =
                data.website;
        }

        if (this.bioInput) {
            this.bioInput.value =
                data.bio;
        }

        if (this.genderInput) {
            this.genderInput.value =
                data.gender;
        }

        if (this.suggestionsInput) {
            this.suggestionsInput.checked =
                data.showSuggestions;
        }

        this.currentPhotoUrl =
            data.photoUrl;

        this.currentPhotoPath =
            data.photoPath;

        this.updateAvatarImages(
            data.photoUrl ||
            DEFAULT_AVATAR
        );

        this.originalData = {
            name:
                data.name,

            website:
                data.website,

            bio:
                data.bio,

            gender:
                data.gender,

            showSuggestions:
                data.showSuggestions
        };

        this.selectedFile =
            null;

        if (this.fileInput) {
            this.fileInput.value =
                '';
        }

        localStorage.setItem(
            'app_user_name',
            data.name
        );

        if (data.photoUrl) {
            localStorage.setItem(
                'app_user_avatar',
                data.photoUrl
            );
        } else {
            localStorage.removeItem(
                'app_user_avatar'
            );
        }

        this.clearFieldErrors();
        this.updatePreview();
        this.updateDirtyState();
    },


    async loadProfile(user) {
        const revision =
            ++this.requestRevision;

        this.hideFeedback();
        this.setBusy(true);

        this.setStatus(
            'loading',
            'edit_profile_status_loading'
        );

        try {
            const snapshot =
                await getDoc(
                    doc(
                        db,
                        'users_profile',
                        user.uid
                    )
                );

            if (
                revision !==
                    this.requestRevision ||
                this.currentUser?.uid !==
                    user.uid
            ) {
                return;
            }

            const profile =
                this.normalizeProfileData(
                    snapshot.exists()
                        ? snapshot.data()
                        : null,
                    user
                );

            this.applyProfileData(
                profile
            );

            this.setBusy(false);

            this.setStatus(
                'saved',
                'edit_profile_status_saved'
            );
        } catch (error) {
            console.error(
                'Profile load failed:',
                error
            );

            if (
                revision !==
                this.requestRevision
            ) {
                return;
            }

            const fallback =
                this.normalizeProfileData(
                    null,
                    user
                );

            this.applyProfileData(
                fallback
            );

            this.setBusy(false);

            this.showFeedback(
                'edit_profile_error_load'
            );
        }
    },


    getAvatarExtension(file) {
        const extensions = {
            'image/jpeg':
                'jpg',

            'image/png':
                'png',

            'image/webp':
                'webp'
        };

        return extensions[file.type] ||
            'jpg';
    },


    async uploadSelectedAvatar(
        userId
    ) {
        if (!this.selectedFile) {
            return {
                photoUrl:
                    this.currentPhotoUrl,

                photoPath:
                    this.currentPhotoPath,

                uploadedPath:
                    ''
            };
        }

        if (
            !this.validateSelectedFile(
                this.selectedFile
            )
        ) {
            throw new Error(
                'INVALID_AVATAR'
            );
        }

        const extension =
            this.getAvatarExtension(
                this.selectedFile
            );

        const photoPath =
            `user_avatars/${userId}/profile_${Date.now()}.${extension}`;

        const avatarReference =
            ref(
                storage,
                photoPath
            );

        await uploadBytes(
            avatarReference,
            this.selectedFile,
            {
                contentType:
                    this.selectedFile.type,

                customMetadata: {
                    ownerId:
                        userId,

                    purpose:
                        'profile-avatar'
                }
            }
        );

        const photoUrl =
            await getDownloadURL(
                avatarReference
            );

        return {
            photoUrl,
            photoPath,

            uploadedPath:
                photoPath
        };
    },


    async deleteAvatarPath(
        photoPath
    ) {
        if (
            !photoPath ||
            !this.currentUser ||
            !photoPath.startsWith(
                `user_avatars/${this.currentUser.uid}/`
            )
        ) {
            return;
        }

        try {
            await deleteObject(
                ref(
                    storage,
                    photoPath
                )
            );
        } catch (error) {
            if (
                error?.code !==
                'storage/object-not-found'
            ) {
                console.warn(
                    'Old avatar cleanup failed:',
                    error
                );
            }
        }
    },


    logProfileChanges(
        previousData,
        nextData
    ) {
        if (
            typeof window.logActivity !==
            'function'
        ) {
            return;
        }

        if (
            nextData.name !==
            previousData.name
        ) {
            window.logActivity(
                'account',
                'fa-id-card',
                'al_name',
                'al_name_changed',
                nextData.name
            );
        }

        if (
            nextData.bio !==
            previousData.bio
        ) {
            if (!nextData.bio) {
                window.logActivity(
                    'account',
                    'fa-eraser',
                    'al_bio',
                    'al_bio_removed',
                    ''
                );
            } else {
                window.logActivity(
                    'account',
                    'fa-pen',
                    'al_bio',
                    'al_bio_changed_to',
                    nextData.bio
                );
            }
        }
    },


    async saveProfile() {
        if (
            this.isSaving ||
            !this.currentUser
        ) {
            return;
        }

        const formData =
            this.validateForm();

        if (!formData) {
            return;
        }

        const user =
            this.currentUser;

        const previousData = {
            ...this.originalData
        };

        const previousPhotoUrl =
            this.currentPhotoUrl;

        const previousPhotoPath =
            this.currentPhotoPath;

        const previousAuthName =
            user.displayName || '';

        const previousAuthPhoto =
            user.photoURL || null;

        const revision =
            ++this.requestRevision;

        let uploadedPath =
            '';

        this.isSaving =
            true;

        this.hideFeedback();
        this.setBusy(true);

        this.setStatus(
            'saving',
            'edit_profile_status_saving'
        );

        try {
            const avatar =
                await this.uploadSelectedAvatar(
                    user.uid
                );

            uploadedPath =
                avatar.uploadedPath;

            await updateProfile(
                user,
                {
                    displayName:
                        formData.name,

                    photoURL:
                        avatar.photoUrl ||
                        null
                }
            );

            const batch =
                writeBatch(db);

            batch.set(
                doc(
                    db,
                    'users_profile',
                    user.uid
                ),
                {
                    name:
                        formData.name,

                    website:
                        formData.website,

                    bio:
                        formData.bio,

                    gender:
                        formData.gender,

                    showSuggestions:
                        formData.showSuggestions,

                    photoUrl:
                        avatar.photoUrl || '',

                    photoPath:
                        avatar.photoPath || '',

                    lastUpdated:
                        serverTimestamp()
                },
                {
                    merge: true
                }
            );

            batch.set(
                doc(
                    db,
                    'home',
                    user.uid
                ),
                {
                    displayName:
                        formData.name,

                    photoURL:
                        avatar.photoUrl || '',

                    profileUpdatedAt:
                        serverTimestamp()
                },
                {
                    merge: true
                }
            );

            try {
                await batch.commit();
            } catch (error) {
                try {
                    await updateProfile(
                        user,
                        {
                            displayName:
                                previousAuthName,

                            photoURL:
                                previousAuthPhoto
                        }
                    );
                } catch (rollbackError) {
                    console.warn(
                        'Auth profile rollback failed:',
                        rollbackError
                    );
                }

                throw error;
            }

            if (
                revision !==
                    this.requestRevision ||
                this.currentUser?.uid !==
                    user.uid
            ) {
                return;
            }

            this.currentPhotoUrl =
                avatar.photoUrl || '';

            this.currentPhotoPath =
                avatar.photoPath || '';

            this.originalData = {
                name:
                    formData.name,

                website:
                    formData.website,

                bio:
                    formData.bio,

                gender:
                    formData.gender,

                showSuggestions:
                    formData.showSuggestions
            };

            this.selectedFile =
                null;

            if (this.fileInput) {
                this.fileInput.value =
                    '';
            }

            this.revokePreviewObjectUrl();

            this.updateAvatarImages(
                this.currentPhotoUrl ||
                DEFAULT_AVATAR
            );

            localStorage.setItem(
                'app_user_name',
                formData.name
            );

            if (this.currentPhotoUrl) {
                localStorage.setItem(
                    'app_user_avatar',
                    this.currentPhotoUrl
                );
            } else {
                localStorage.removeItem(
                    'app_user_avatar'
                );
            }

            this.logProfileChanges(
                previousData,
                formData
            );

            if (
                uploadedPath &&
                previousPhotoPath &&
                previousPhotoPath !==
                    uploadedPath
            ) {
                this.deleteAvatarPath(
                    previousPhotoPath
                );
            }

            this.showToast(
                'success',
                'edit_profile_toast_saved_title',
                'edit_profile_toast_saved_message'
            );
        } catch (error) {
            console.error(
                'Profile save failed:',
                error
            );

            if (uploadedPath) {
                await this.deleteAvatarPath(
                    uploadedPath
                );
            }

            this.currentPhotoUrl =
                previousPhotoUrl;

            this.currentPhotoPath =
                previousPhotoPath;

            this.showFeedback(
                'edit_profile_error_save'
            );

            this.showToast(
                'error',
                'edit_profile_toast_error_title',
                'edit_profile_error_save'
            );
        } finally {
            if (
                revision ===
                this.requestRevision
            ) {
                this.isSaving =
                    false;

                this.setBusy(false);
                this.updateDirtyState();
            }
        }
    },


    cacheElements(root) {
        this.root =
            root;

        this.form =
            root.querySelector(
                '#edit-profile-form'
            );

        this.saveButton =
            root.querySelector(
                '#edit-profile-save-button'
            );

        this.saveButtonCopy =
            this.saveButton?.querySelector(
                'span'
            );

        this.saveStatus =
            root.querySelector(
                '#edit-profile-save-status'
            );

        this.saveStatusCopy =
            this.saveStatus?.querySelector(
                'span'
            );

        this.avatarButton =
            root.querySelector(
                '#edit-profile-avatar-button'
            );

        this.changePhotoButton =
            root.querySelector(
                '#edit-profile-change-photo-button'
            );

        this.fileInput =
            root.querySelector(
                '#edit-profile-file-input'
            );

        this.avatarImage =
            root.querySelector(
                '#edit-profile-avatar'
            );

        this.completionValue =
            root.querySelector(
                '#edit-profile-completion-value'
            );

        this.completionProgress =
            root.querySelector(
                '#edit-profile-completion-progress'
            );

        this.completionFill =
            root.querySelector(
                '#edit-profile-completion-fill'
            );

        this.feedback =
            root.querySelector(
                '#edit-profile-feedback'
            );

        this.feedbackMessage =
            root.querySelector(
                '#edit-profile-feedback-message'
            );

        this.retryButton =
            root.querySelector(
                '#edit-profile-retry-button'
            );

        this.toast =
            root.querySelector(
                '#edit-profile-toast'
            );

        this.toastIcon =
            this.toast?.querySelector(
                '.edit-profile-toast__icon'
            );

        this.toastTitle =
            root.querySelector(
                '#edit-profile-toast-title'
            );

        this.toastMessage =
            root.querySelector(
                '#edit-profile-toast-message'
            );

        this.toastClose =
            root.querySelector(
                '#edit-profile-toast-close'
            );

        this.announcer =
            root.querySelector(
                '#edit-profile-announcer'
            );

        this.nameInput =
            root.querySelector(
                '#inp-name'
            );

        this.websiteInput =
            root.querySelector(
                '#inp-website'
            );

        this.bioInput =
            root.querySelector(
                '#inp-bio'
            );

        this.bioCount =
            root.querySelector(
                '#edit-profile-bio-count'
            );

        this.genderInput =
            root.querySelector(
                '#inp-gender'
            );

        this.suggestionsInput =
            root.querySelector(
                '#inp-suggestions'
            );

        this.nameError =
            root.querySelector(
                '#edit-profile-name-error'
            );

        this.websiteError =
            root.querySelector(
                '#edit-profile-website-error'
            );
    },


    hasRequiredStructure() {
        return Boolean(
            this.root &&
            this.form &&
            this.saveButton &&
            this.saveStatus &&
            this.avatarButton &&
            this.changePhotoButton &&
            this.fileInput &&
            this.avatarImage &&
            this.completionValue &&
            this.completionProgress &&
            this.completionFill &&
            this.feedback &&
            this.feedbackMessage &&
            this.retryButton &&
            this.toast &&
            this.toastTitle &&
            this.toastMessage &&
            this.toastClose &&
            this.announcer &&
            this.nameInput &&
            this.websiteInput &&
            this.bioInput &&
            this.bioCount &&
            this.genderInput &&
            this.suggestionsInput &&
            this.nameError &&
            this.websiteError
        );
    },


    bindEvents() {
        this.eventController =
            new AbortController();

        const { signal } =
            this.eventController;

        this.form.addEventListener(
            'submit',
            (event) => {
                event.preventDefault();
                this.saveProfile();
            },
            {
                signal
            }
        );

        const openFilePicker =
            () => {
                this.fileInput.click();
            };

        this.avatarButton.addEventListener(
            'click',
            openFilePicker,
            {
                signal
            }
        );

        this.changePhotoButton.addEventListener(
            'click',
            openFilePicker,
            {
                signal
            }
        );

        this.fileInput.addEventListener(
            'change',
            () => {
                const file =
                    this.fileInput.files?.[0];

                if (file) {
                    this.handleSelectedFile(
                        file
                    );
                }
            },
            {
                signal
            }
        );

        [
            this.nameInput,
            this.websiteInput,
            this.bioInput
        ].forEach((input) => {
            input.addEventListener(
                'input',
                () => {
                    this.clearFieldErrors();
                    this.updatePreview();
                    this.updateDirtyState();
                },
                {
                    signal
                }
            );
        });

        [
            this.genderInput,
            this.suggestionsInput
        ].forEach((input) => {
            input.addEventListener(
                'change',
                () => {
                    this.updatePreview();
                    this.updateDirtyState();
                },
                {
                    signal
                }
            );
        });

        this.retryButton.addEventListener(
            'click',
            () => {
                if (this.currentUser) {
                    this.loadProfile(
                        this.currentUser
                    );
                }
            },
            {
                signal
            }
        );

        this.toastClose.addEventListener(
            'click',
            () => {
                this.hideToast();
            },
            {
                signal
            }
        );
    },


    init() {
        const root =
            document.querySelector(
                '.edit-profile-settings'
            );

        if (!root) {
            return;
        }

        this.destroy();
        this.cacheElements(root);

        if (!this.hasRequiredStructure()) {
            console.error(
                'Edit Profile page structure is incomplete.'
            );

            return;
        }

        this.translatePage();
        this.bindEvents();
        this.applyCachedIdentity();

        this.setBusy(true);

        this.setStatus(
            'loading',
            'edit_profile_status_loading'
        );

        this.authUnsubscribe =
            onAuthStateChanged(
                auth,
                (user) => {
                    this.requestRevision +=
                        1;

                    this.currentUser =
                        user;

                    if (!user) {
                        this.setBusy(false);

                        this.showFeedback(
                            'edit_profile_error_auth'
                        );

                        return;
                    }

                    this.loadProfile(user);
                }
            );
    },


    destroy() {
        this.requestRevision +=
            1;

        this.eventController
            ?.abort();

        this.eventController =
            null;

        this.authUnsubscribe
            ?.();

        this.authUnsubscribe =
            null;

        window.clearTimeout(
            this.toastTimer
        );

        this.toastTimer =
            null;

        this.revokePreviewObjectUrl();

        this.root = null;
        this.form = null;
        this.saveButton = null;
        this.saveButtonCopy = null;
        this.saveStatus = null;
        this.saveStatusCopy = null;
        this.avatarButton = null;
        this.changePhotoButton = null;
        this.fileInput = null;
        this.avatarImage = null;
        this.completionValue = null;
        this.completionProgress = null;
        this.completionFill = null;
        this.feedback = null;
        this.feedbackMessage = null;
        this.retryButton = null;
        this.toast = null;
        this.toastIcon = null;
        this.toastTitle = null;
        this.toastMessage = null;
        this.toastClose = null;
        this.announcer = null;
        this.nameInput = null;
        this.websiteInput = null;
        this.bioInput = null;
        this.bioCount = null;
        this.genderInput = null;
        this.suggestionsInput = null;
        this.nameError = null;
        this.websiteError = null;

        this.currentUser = null;
        this.originalData = null;
        this.selectedFile = null;
        this.currentPhotoUrl = '';
        this.currentPhotoPath = '';
        this.isBusy = true;
        this.isSaving = false;
    }
};


export function initProfileEdit() {
    EditProfilePage.init();
}


export function destroyProfileEdit() {
    EditProfilePage.destroy();
}


export function saveProfileChanges() {
    return EditProfilePage.saveProfile();
}


export function triggerUpload() {
    EditProfilePage.fileInput?.click();
}


window.initProfileEdit =
    initProfileEdit;

window.destroyProfileEdit =
    destroyProfileEdit;

window.saveProfileChanges =
    saveProfileChanges;

window.triggerUpload =
    triggerUpload;