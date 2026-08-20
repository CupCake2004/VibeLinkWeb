import { db, auth } from '../login/firebase-config.js';
import {
    collection,
    doc,
    query,
    orderBy,
    onSnapshot,
    serverTimestamp,
    updateDoc,
    arrayUnion,
    arrayRemove,
    increment,
    writeBatch,
    setDoc,
    deleteDoc,
    addDoc,
    limit as limitDocs
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const FEED_COLLECTION = "live_feed";
const REPORTS_COLLECTION = "live_feed_reports";
const COMMENTS_COLLECTION = "comments";
const FEED_LIMIT = 50;
const COMMENTS_LIMIT = 150;
const MAX_POST_LENGTH = 500;
const MAX_COMMENT_LENGTH = 300;
const POST_PREVIEW_LENGTH = 240;
const POST_COOLDOWN_MS = 6000;
const COMMENT_COOLDOWN_MS = 2500;
const DEFAULT_AVATAR_URL = "../assets/default_avatar.png";
const FEED_STATE_KEY = "__liveFeedRuntime";

window.init_feed = function initFeed() {
    if (window[FEED_STATE_KEY]?.cleanup) {
        window[FEED_STATE_KEY].cleanup();
    }

    const postBtn = document.getElementById("feed-post-btn");
    const inputArea = document.getElementById("feed-post-input");
    const anonCheckbox = document.getElementById("feed-anon-checkbox");
    const postsContainer = document.getElementById("feed-posts-container");

    const feedModalOverlay = document.getElementById('feed-modal-overlay');
    const reportCard = document.getElementById('feed-report-card');
    const deleteCard = document.getElementById('feed-delete-card');
    const cancelReportBtn = document.getElementById('feed-cancel-report-btn');
    const submitReportBtn = document.getElementById('feed-submit-report-btn');
    const reportReasonInput = document.getElementById('feed-report-reason');
    const cancelDeleteBtn = document.getElementById('feed-cancel-delete-btn');
    const confirmDeleteBtn = document.getElementById('feed-confirm-delete-btn');

    if (!postBtn || !inputArea || !postsContainer) {
        console.warn("Live Feed: required DOM nodes were not found.");
        return;
    }

    const controller = new AbortController();
    const unsubscribers = [];
    const commentUnsubscribers = new Map();
    let feedUnsubscriber = null;
    let timeInterval = null;
    let currentUser = auth.currentUser || null;
    let activeUid = null;
    let isPosting = false;
    let lastPostAt = 0;
    let lastCommentAt = 0;
    let composerCounter = null;
    let pendingDeleteId = null;
    let pendingReportId = null;

    const t = (key, fallback) => {
        if (window.LanguageProvider?.getText) {
            return window.LanguageProvider.getText(key) || fallback;
        }
        return fallback;
    };

    const runtime = {
        cleanup() {
            controller.abort();
            unsubscribers.forEach((unsubscribe) => safeCall(unsubscribe));
            safeCall(feedUnsubscriber);
            commentUnsubscribers.forEach((unsubscribe) => safeCall(unsubscribe));
            commentUnsubscribers.clear();
            if (timeInterval) window.clearInterval(timeInterval);
            if (composerCounter?.dataset.feedGenerated === "true") composerCounter.remove();
        }
    };

    window[FEED_STATE_KEY] = runtime;

    setupComposer();
    bindEvents();
    bindAuth();

    function setupComposer() {
        inputArea.maxLength = MAX_POST_LENGTH;
        postBtn.type = "button";

        inputArea.parentElement
            ?.querySelectorAll('.feed-char-counter[data-feed-generated="true"]')
            .forEach((node) => node.remove());

        composerCounter = document.createElement("div");
        composerCounter.className = "feed-char-counter";
        composerCounter.dataset.feedGenerated = "true";
        inputArea.insertAdjacentElement("afterend", composerCounter);

        inputArea.addEventListener("input", () => {
            autoResizeTextarea(inputArea);
            updateComposerState();
        }, { signal: controller.signal });

        inputArea.addEventListener("keydown", (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                event.preventDefault();
                postBtn.click();
            }
        }, { signal: controller.signal });

        autoResizeTextarea(inputArea);
        updateComposerState();
    }

    function bindEvents() {
        postBtn.addEventListener("click", createPost, { signal: controller.signal });
        postsContainer.addEventListener("click", handleFeedClick, { signal: controller.signal });
        postsContainer.addEventListener("keydown", handleFeedKeydown, { signal: controller.signal });

        timeInterval = window.setInterval(updateVisibleTimes, 10000);

        if (cancelReportBtn) cancelReportBtn.addEventListener('click', closeFeedModals, { signal: controller.signal });
        if (cancelDeleteBtn) cancelDeleteBtn.addEventListener('click', closeFeedModals, { signal: controller.signal });
        
        if (feedModalOverlay) {
            feedModalOverlay.addEventListener('click', (e) => {
                if (e.target === feedModalOverlay) closeFeedModals();
            }, { signal: controller.signal });
        }

        if (submitReportBtn) {
            submitReportBtn.addEventListener('click', async () => {
                if (!pendingReportId || !requireUser()) return;
                const reason = normalizeText(reportReasonInput.value, 200);
                if (!reason) {
                    showToast(t("feed_report_prompt", "Please enter a reason."), "error");
                    return;
                }
                
                try {
                    await addDoc(collection(db, REPORTS_COLLECTION), {
                        postId: pendingReportId,
                        reporterId: currentUser.uid,
                        reason: reason,
                        timestamp: serverTimestamp()
                    });
                    showToast(t("feed_report_sent", "Report sent."));
                } catch (error) {
                    console.error("Report error:", error);
                    showToast(t("feed_report_error", "Could not send report."), "error");
                }
                
                closeFeedModals();
            }, { signal: controller.signal });
        }

        if (confirmDeleteBtn) {
            confirmDeleteBtn.addEventListener('click', async () => {
                if (!pendingDeleteId || !requireUser()) return;
                
                try {
                    await deleteDoc(doc(db, FEED_COLLECTION, pendingDeleteId));
                    showToast(t("feed_deleted", "Post deleted."));
                } catch (error) {
                    console.error("Delete post error:", error);
                    showToast(t("feed_delete_error", "Could not delete post."), "error");
                }
                
                closeFeedModals();
            }, { signal: controller.signal });
        }
    }

    function closeFeedModals() {
        if(feedModalOverlay) feedModalOverlay.style.display = 'none';
        if(reportCard) reportCard.style.display = 'none';
        if(deleteCard) deleteCard.style.display = 'none';
        pendingDeleteId = null;
        pendingReportId = null;
        if(reportReasonInput) reportReasonInput.value = '';
    }

    function bindAuth() {
        const unsubscribeAuth = onAuthStateChanged(auth, handleAuthChange);
        unsubscribers.push(unsubscribeAuth);
        handleAuthChange(auth.currentUser || null);
    }

    function handleAuthChange(user) {
        currentUser = user || null;

        if (!currentUser) {
            cleanupRealtime();
            activeUid = null;
            renderState("fa-solid fa-lock", t("feed_login_required", "Sign in to see and post live vibes."));
            updateComposerState();
            return;
        }

        if (activeUid === currentUser.uid && feedUnsubscriber) {
            updateComposerState();
            return;
        }

        cleanupRealtime();
        activeUid = currentUser.uid;
        renderState("fa-solid fa-circle-notch fa-spin", t("feed_loading", "Loading posts..."));
        subscribeToFeed();
        updateComposerState();
    }

    function cleanupRealtime() {
        safeCall(feedUnsubscriber);
        feedUnsubscriber = null;
        commentUnsubscribers.forEach((unsubscribe) => safeCall(unsubscribe));
        commentUnsubscribers.clear();
    }

    function subscribeToFeed() {
        const feedQuery = query(
            collection(db, FEED_COLLECTION),
            orderBy("timestamp", "desc"),
            limitDocs(FEED_LIMIT)
        );

        feedUnsubscriber = onSnapshot(feedQuery, (snapshot) => {
            if (!currentUser) return;

            if (snapshot.empty) {
                renderState("fa-regular fa-comment-dots", t("feed_empty", "No posts yet. Be the first to break the ice!"));
                cleanupListenersForVisiblePosts(new Set());
                return;
            }

            const visiblePostIds = new Set();
            const fragment = document.createDocumentFragment();

            snapshot.docs.forEach((postSnap) => {
                const postId = postSnap.id;
                const data = postSnap.data();

                if (data.authorAccountDeactivated === true) {
                    return;
                }

                visiblePostIds.add(postId);

                let postEl = document.getElementById(postElementId(postId));
                if (!postEl) postEl = buildPostElement(postId);

                updatePostElement(postEl, postId, data);
                fragment.appendChild(postEl);
            });

            postsContainer.replaceChildren(fragment);
            cleanupListenersForVisiblePosts(visiblePostIds);
            updateVisibleTimes();
            scrollToHashPostOnce();
        }, (error) => {
            console.error("Error fetching feed:", error);
            renderState("fa-solid fa-triangle-exclamation", t("feed_error_load", "Error loading feed."), "error");
        });
    }

    function cleanupListenersForVisiblePosts(visiblePostIds) {
        commentUnsubscribers.forEach((unsubscribe, postId) => {
            if (!visiblePostIds.has(postId)) {
                safeCall(unsubscribe);
                commentUnsubscribers.delete(postId);
            }
        });
    }

    async function createPost() {
        if (!requireUser()) return;

        const text = normalizeText(inputArea.value, MAX_POST_LENGTH);
        if (!text || isPosting) return;

        const remainingCooldown = POST_COOLDOWN_MS - (Date.now() - lastPostAt);
        if (remainingCooldown > 0) {
            showToast(t("feed_wait_post", "Wait a few seconds before posting again."));
            return;
        }

        isPosting = true;
        setPostButtonLoading(true);

        const isAnonymous = anonCheckbox ? anonCheckbox.checked : true;
        const postRef = doc(collection(db, FEED_COLLECTION));

        try {
            await setDoc(postRef, {
                text,
                authorId: currentUser.uid,
                authorName: isAnonymous ? createAnonymousHandle() : cleanName(currentUser.displayName, "User"),
                authorPhoto: isAnonymous ? "" : (currentUser.photoURL || ""),
                isAnonymous,
                likedBy: [],
                commentsCount: 0,
                timestamp: serverTimestamp()
            });

            inputArea.value = "";
            autoResizeTextarea(inputArea);
            lastPostAt = Date.now();
            showToast(t("feed_posted", "Posted."));
        } catch (error) {
            console.error("Error posting to feed:", error);
            showToast(t("feed_error", "Error posting. Try again."), "error");
        } finally {
            isPosting = false;
            setPostButtonLoading(false);
            updateComposerState();
        }
    }

    function buildPostElement(postId) {
        const article = document.createElement("article");
        article.className = "feed-post-card";
        article.id = postElementId(postId);
        article.dataset.postId = postId;

        const header = createNode("div", "post-header-small");
        const avatar = createNode("div", "post-avatar-small");
        const info = createNode("div", "post-info-small");
        const author = createNode("h4", "post-author-name");
        const time = createNode("span", "time-text");
        info.append(author, time);
        header.append(avatar, info);

        const text = createNode("p", "post-text-small");
        const moreBtn = createButton("post-more-btn action-small-btn", t("feed_show_more", "Show more"));
        moreBtn.hidden = true;

        const footer = createNode("div", "post-footer-small");
        
        footer.append(
            createActionTooltip("like-btn", "fa-regular fa-heart", "0", "feed_like", t("feed_like", "Like"), postId),
            createActionTooltip("comment-btn", "fa-regular fa-comment", "0", "feed_comment", t("feed_comment", "Comment"), postId),
            createActionTooltip("share-post-btn", "fa-solid fa-share-nodes", "", "feed_share", t("feed_share", "Share"), postId),
            createActionTooltip("report-post-btn", "fa-regular fa-flag", "", "feed_report", t("feed_report", "Report"), postId),
            createActionTooltip("delete-post-btn", "fa-regular fa-trash-can", "", "feed_delete", t("feed_delete", "Delete"), postId)
        );

        const commentsSection = createNode("div", "comments-section");
        commentsSection.id = commentsSectionId(postId);
        commentsSection.dataset.postId = postId;

        const commentsList = createNode("div", "comments-list");
        commentsList.id = commentsListId(postId);
        commentsList.appendChild(createInlineState("fa-solid fa-circle-notch fa-spin", t("feed_loading", "Loading...")));

        const replyContext = createNode("div", "reply-context");
        replyContext.id = replyContextId(postId);
        replyContext.hidden = true;
        const replyLabel = createNode("span", "reply-context-label");
        const cancelReply = createButton("cancel-reply-btn", "");
        cancelReply.dataset.id = postId;
        cancelReply.type = "button";
        cancelReply.title = t("feed_cancel_reply", "Cancel reply");
        cancelReply.setAttribute("aria-label", t("feed_cancel_reply", "Cancel reply"));
        cancelReply.appendChild(createIcon("fa-solid fa-xmark"));
        replyContext.append(replyLabel, cancelReply);

        const commentRow = createNode("div", "comment-input-row");
        const commentInput = document.createElement("input");
        commentInput.type = "text";
        commentInput.className = "comment-input";
        commentInput.id = commentInputId(postId);
        commentInput.maxLength = MAX_COMMENT_LENGTH;
        commentInput.autocomplete = "off";
        commentInput.placeholder = t("feed_comment_placeholder", "Write a reply...");

        const sendBtn = createButton("send-comment-btn", "");
        sendBtn.dataset.id = postId;
        sendBtn.type = "button";
        sendBtn.setAttribute("aria-label", t("feed_send_comment", "Send comment"));
        sendBtn.appendChild(createIcon("fa-solid fa-paper-plane"));
        commentRow.append(commentInput, sendBtn);

        commentsSection.append(commentsList, replyContext, commentRow);
        article.append(header, text, moreBtn, footer, commentsSection);
        return article;
    }

    function updatePostElement(article, postId, data) {
        article.__feedText = getText(data.text);
        article.dataset.authorId = getText(data.authorId);

        renderAvatar(article.querySelector(".post-avatar-small"), data, "post");
        article.querySelector(".post-author-name").textContent = getAuthorName(data);

        const timestampMs = timestampToMs(data.timestamp);
        const timeEl = article.querySelector(".time-text");
        timeEl.dataset.ts = String(timestampMs);
        timeEl.textContent = formatTimeAgo(timestampMs);

        setExpandablePostText(article, article.__feedText);

        const likedBy = Array.isArray(data.likedBy) ? data.likedBy : [];
        const isLikedByMe = currentUser ? likedBy.includes(currentUser.uid) : false;
        
        const likeBtn = article.querySelector(".like-btn");
        if (likeBtn) {
            likeBtn.dataset.liked = String(isLikedByMe);
            likeBtn.setAttribute("aria-pressed", String(isLikedByMe));
            likeBtn.querySelector("i").className = isLikedByMe ? "fa-solid fa-heart liked-heart" : "fa-regular fa-heart";
            const likeCountSpan = likeBtn.querySelector(".action-count");
            if(likeCountSpan) likeCountSpan.textContent = String(likedBy.length);
        }

        const commentBtn = article.querySelector(".comment-btn");
        if (commentBtn) {
            const commCountSpan = commentBtn.querySelector(".action-count");
            if(commCountSpan) commCountSpan.textContent = String(Number(data.commentsCount || 0));
        }

        const deleteBtn = article.querySelector(".delete-post-btn");
        const deleteWrapper = deleteBtn?.closest('.feed-tooltip-wrapper');
        if (deleteWrapper) {
            deleteWrapper.hidden = data.authorId !== currentUser?.uid;
        } else if (deleteBtn) {
            deleteBtn.hidden = data.authorId !== currentUser?.uid;
        }

        const reportBtn = article.querySelector(".report-post-btn");
        const reportWrapper = reportBtn?.closest('.feed-tooltip-wrapper');
        if (reportWrapper) {
            reportWrapper.hidden = data.authorId === currentUser?.uid;
        } else if (reportBtn) {
            reportBtn.hidden = data.authorId === currentUser?.uid;
        }
    }

    function setExpandablePostText(article, text) {
        const textEl = article.querySelector(".post-text-small");
        const moreBtn = article.querySelector(".post-more-btn");
        const expanded = article.dataset.expanded === "true";

        if (text.length > POST_PREVIEW_LENGTH) {
            textEl.textContent = expanded ? text : `${text.slice(0, POST_PREVIEW_LENGTH).trimEnd()}...`;
            moreBtn.hidden = false;
            moreBtn.textContent = expanded ? t("feed_show_less", "Show less") : t("feed_show_more", "Show more");
        } else {
            article.dataset.expanded = "false";
            textEl.textContent = text;
            moreBtn.hidden = true;
        }
    }

    async function handleFeedClick(event) {
        const moreBtn = event.target.closest(".post-more-btn");
        const likeBtn = event.target.closest(".like-btn");
        const commentBtn = event.target.closest(".comment-btn");
        const sendCommentBtn = event.target.closest(".send-comment-btn");
        const replyBtn = event.target.closest(".reply-comment-btn");
        const cancelReplyBtn = event.target.closest(".cancel-reply-btn");
        const commentLikeBtn = event.target.closest(".comment-like-btn");
        const shareBtn = event.target.closest(".share-post-btn");
        const reportBtn = event.target.closest(".report-post-btn");
        const deleteBtn = event.target.closest(".delete-post-btn");

        if (moreBtn) {
            const article = moreBtn.closest(".feed-post-card");
            article.dataset.expanded = article.dataset.expanded === "true" ? "false" : "true";
            setExpandablePostText(article, article.__feedText || "");
            return;
        }

        if (shareBtn) {
            await sharePost(shareBtn.dataset.id);
            return;
        }

        if (reportBtn) {
            reportPost(reportBtn.dataset.id);
            return;
        }

        if (deleteBtn) {
            deleteOwnPost(deleteBtn.dataset.id);
            return;
        }

        if (!requireUser()) return;

        if (likeBtn) {
            await togglePostLike(likeBtn);
            return;
        }

        if (commentBtn) {
            toggleComments(commentBtn.dataset.id);
            return;
        }

        if (replyBtn) {
            startReply(replyBtn.dataset.postid, replyBtn.dataset.rootid, replyBtn.dataset.author);
            return;
        }

        if (cancelReplyBtn) {
            clearReplyContext(cancelReplyBtn.dataset.id);
            return;
        }

        if (commentLikeBtn) {
            await toggleCommentLike(commentLikeBtn);
            return;
        }

        if (sendCommentBtn) {
            await sendComment(sendCommentBtn.dataset.id, sendCommentBtn);
        }
    }

    function handleFeedKeydown(event) {
        if (event.key !== "Enter" || !event.target.classList.contains("comment-input")) return;
        event.preventDefault();
        event.target.closest(".comment-input-row")?.querySelector(".send-comment-btn")?.click();
    }

    async function togglePostLike(button) {
        const postId = button.dataset.id;
        const isLikedByMe = button.dataset.liked === "true";
        const postRef = doc(db, FEED_COLLECTION, postId);

        button.disabled = true;
        try {
            await updateDoc(postRef, {
                likedBy: isLikedByMe ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
            });
        } catch (error) {
            console.error("Like error:", error);
            showToast(t("feed_like_error", "Could not update like."), "error");
        } finally {
            button.disabled = false;
        }
    }

    function toggleComments(postId) {
        const commentsSec = document.getElementById(commentsSectionId(postId));
        if (!commentsSec) return;

        const shouldOpen = !commentsSec.classList.contains("open");
        commentsSec.classList.toggle("open", shouldOpen);

        if (shouldOpen) {
            attachCommentsListener(postId);
            window.setTimeout(() => document.getElementById(commentInputId(postId))?.focus(), 80);
        } else {
            detachCommentsListener(postId);
        }
    }

    function attachCommentsListener(postId) {
        if (commentUnsubscribers.has(postId)) return;

        const listContainer = document.getElementById(commentsListId(postId));
        if (!listContainer) return;

        if (!listContainer.dataset.loaded) {
            listContainer.replaceChildren(createInlineState("fa-solid fa-circle-notch fa-spin", t("feed_loading", "Loading...")));
        }

        const commentsQuery = query(
            collection(db, FEED_COLLECTION, postId, COMMENTS_COLLECTION),
            orderBy("timestamp", "asc"),
            limitDocs(COMMENTS_LIMIT)
        );

        const unsubscribe = onSnapshot(commentsQuery, (snapshot) => {
            renderComments(postId, snapshot);
        }, (error) => {
            console.error("Comments error:", error);
            const currentList = document.getElementById(commentsListId(postId));
            if (currentList) {
                currentList.replaceChildren(createInlineState("fa-solid fa-triangle-exclamation", t("feed_error_permissions", "Permission error. Check Firebase Rules!")));
            }
        });

        commentUnsubscribers.set(postId, unsubscribe);
    }

    function detachCommentsListener(postId) {
        const unsubscribe = commentUnsubscribers.get(postId);
        safeCall(unsubscribe);
        commentUnsubscribers.delete(postId);
    }

    function renderComments(postId, snapshot) {
        const list = document.getElementById(commentsListId(postId));
        if (!list) {
            detachCommentsListener(postId);
            return;
        }

        list.dataset.loaded = "true";

        if (snapshot.empty) {
            list.replaceChildren(createInlineState("fa-regular fa-comment", t("feed_no_comments", "No comments yet. Be the first to reply!")));
            return;
        }

        const wasNearBottom = list.scrollHeight - list.clientHeight <= list.scrollTop + 24;
        const comments = snapshot.docs
            .map((commentSnap) => ({
                id: commentSnap.id,
                ...commentSnap.data()
            }))
            .filter(
                (comment) =>
                    comment.authorAccountDeactivated !== true
            );

        if (!comments.length) {
            list.replaceChildren(
                createInlineState(
                    "fa-regular fa-comment",
                    t(
                        "feed_no_comments",
                        "No comments yet. Be the first to reply!"
                    )
                )
            );
            return;
        }

        const commentIds = new Set(comments.map((comment) => comment.id));
        const parents = [];
        const repliesMap = new Map();

        comments.forEach((comment) => {
            if (comment.parentId && commentIds.has(comment.parentId)) {
                if (!repliesMap.has(comment.parentId)) repliesMap.set(comment.parentId, []);
                repliesMap.get(comment.parentId).push(comment);
            } else {
                parents.push(comment);
            }
        });

        const fragment = document.createDocumentFragment();
        parents.forEach((parent) => {
            fragment.appendChild(buildCommentNode(parent, false, postId, parent.id));

            const replies = repliesMap.get(parent.id) || [];
            if (replies.length) {
                const repliesContainer = createNode("div", "replies-container");
                replies.forEach((reply) => {
                    repliesContainer.appendChild(buildCommentNode(reply, true, postId, parent.id));
                });
                fragment.appendChild(repliesContainer);
            }
        });

        list.replaceChildren(fragment);
        if (wasNearBottom) {
            list.scrollTop = list.scrollHeight;
        }
    }

    function buildCommentNode(comment, isReply, postId, rootParentId) {
        const item = createNode("div", isReply ? "comment-item is-reply" : "comment-item");
        item.dataset.commentId = comment.id;
        if (isReply) item.dataset.parentId = rootParentId;

        const avatar = createNode("div", "comment-avatar");
        renderAvatar(avatar, comment, "comment");

        const wrapper = createNode("div", "comment-content-wrapper");
        const bubble = createNode("div", "comment-content");
        const author = createNode("div", "comment-author", getAuthorName(comment));
        const text = createNode("div", "comment-text", getText(comment.text));
        bubble.append(author, text);

        const actions = createNode("div", "comment-actions");
        const reply = createButton("reply-comment-btn", t("feed_reply", "Reply"));
        reply.dataset.author = getAuthorName(comment);
        reply.dataset.postid = postId;
        reply.dataset.rootid = rootParentId;

        const likedBy = Array.isArray(comment.likedBy) ? comment.likedBy : [];
        const isLikedByMe = currentUser ? likedBy.includes(currentUser.uid) : false;
        const like = createButton("comment-like-btn", "");
        like.dataset.postid = postId;
        like.dataset.commentid = comment.id;
        like.dataset.liked = String(isLikedByMe);
        like.setAttribute("aria-pressed", String(isLikedByMe));
        like.appendChild(createIcon(isLikedByMe ? "fa-solid fa-heart liked-heart" : "fa-regular fa-heart"));
        if (likedBy.length) like.appendChild(document.createTextNode(String(likedBy.length)));

        actions.append(reply, like);
        wrapper.append(bubble, actions);
        item.append(avatar, wrapper);
        return item;
    }

    function startReply(postId, rootParentId, authorName) {
        const input = document.getElementById(commentInputId(postId));
        if (!input) return;

        input.dataset.replyparent = rootParentId;
        input.placeholder = t("feed_replying_to", "Replying to {name}...").replace("{name}", authorName);

        if (!input.value.trim()) {
            input.value = `@${authorName} `;
        }

        const context = document.getElementById(replyContextId(postId));
        const label = context?.querySelector(".reply-context-label");
        if (context && label) {
            label.textContent = t("feed_replying_to", "Replying to {name}...").replace("{name}", authorName);
            context.hidden = false;
        }

        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
    }

    function clearReplyContext(postId) {
        const input = document.getElementById(commentInputId(postId));
        if (input) {
            delete input.dataset.replyparent;
            input.placeholder = t("feed_comment_placeholder", "Write a reply...");
        }

        const context = document.getElementById(replyContextId(postId));
        if (context) context.hidden = true;
    }

    async function sendComment(postId, button) {
        const input = document.getElementById(commentInputId(postId));
        const text = normalizeText(input?.value || "", MAX_COMMENT_LENGTH);
        if (!text) return;

        const remainingCooldown = COMMENT_COOLDOWN_MS - (Date.now() - lastCommentAt);
        if (remainingCooldown > 0) {
            showToast(t("feed_wait_comment", "Wait a moment before commenting again."));
            return;
        }

        button.disabled = true;

        try {
            const commentRef = doc(collection(db, FEED_COLLECTION, postId, COMMENTS_COLLECTION));
            const postRef = doc(db, FEED_COLLECTION, postId);
            const batch = writeBatch(db);
            const hideIdentity = currentUser.isAnonymous || (!currentUser.displayName && !currentUser.photoURL);

            batch.set(commentRef, {
                text,
                authorId: currentUser.uid,
                authorName: hideIdentity ? createAnonymousHandle() : cleanName(currentUser.displayName, "User"),
                authorPhoto: hideIdentity ? "" : (currentUser.photoURL || ""),
                isAnonymous: hideIdentity,
                likedBy: [],
                parentId: input.dataset.replyparent || null,
                timestamp: serverTimestamp()
            });
            batch.update(postRef, { commentsCount: increment(1) });
            await batch.commit();

            input.value = "";
            clearReplyContext(postId);
            lastCommentAt = Date.now();

            const list = document.getElementById(commentsListId(postId));
            window.setTimeout(() => {
                if (list) list.scrollTop = list.scrollHeight;
            }, 80);
        } catch (error) {
            console.error("Error adding comment:", error);
            showToast(t("feed_error_permissions", "Permission error. Check Firebase Rules!"), "error");
        } finally {
            button.disabled = false;
        }
    }

    async function toggleCommentLike(button) {
        const postId = button.dataset.postid;
        const commentId = button.dataset.commentid;
        const isLikedByMe = button.dataset.liked === "true";
        const commentRef = doc(db, FEED_COLLECTION, postId, COMMENTS_COLLECTION, commentId);

        button.disabled = true;
        try {
            await updateDoc(commentRef, {
                likedBy: isLikedByMe ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
            });
        } catch (error) {
            console.error("Comment like error:", error);
            showToast(t("feed_like_error", "Could not update like."), "error");
        } finally {
            button.disabled = false;
        }
    }

    async function sharePost(postId) {
        const url = new URL(window.location.href);
        url.hash = postElementId(postId);

        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(url.toString());
                showToast(t("feed_link_copied", "Post link copied."));
            } else {
                window.prompt(t("feed_copy_link", "Copy this link:"), url.toString());
            }
        } catch (error) {
            console.error("Share error:", error);
            window.prompt(t("feed_copy_link", "Copy this link:"), url.toString());
        }
    }

    function reportPost(postId) {
        if (!requireUser()) return;
        pendingReportId = postId;
        
        if (feedModalOverlay && reportCard) {
            feedModalOverlay.style.display = 'flex';
            reportCard.style.display = 'block';
            if (deleteCard) deleteCard.style.display = 'none';
        }
    }

    function deleteOwnPost(postId) {
        if (!requireUser()) return;
        const postEl = document.getElementById(postElementId(postId));
        
        if (postEl?.dataset.authorId !== currentUser.uid) return;
        pendingDeleteId = postId;

        if (feedModalOverlay && deleteCard) {
            feedModalOverlay.style.display = 'flex';
            deleteCard.style.display = 'block';
            if (reportCard) reportCard.style.display = 'none';
        }
    }

    function renderAvatar(container, data) {
        if (!container) return;

        container.replaceChildren();
        if (data?.isAnonymous) {
            container.appendChild(createIcon("fa-solid fa-user-secret"));
            return;
        }

        const img = document.createElement("img");
        img.src = safeAvatarUrl(data?.authorPhoto);
        img.alt = "";
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        container.appendChild(img);
    }

    function createActionTooltip(className, iconClass, count, labelKey, translatedLabel, postId) {
        const wrapper = createNode("div", "feed-tooltip-wrapper");
        
        const button = createButton(`action-small-btn ${className}`, "");
        button.dataset.id = postId;
        button.setAttribute("aria-label", translatedLabel);
        
        button.appendChild(createIcon(iconClass));
        if (count !== "") {
            button.appendChild(createNode("span", "action-count", count));
        }

        const tooltip = createNode("div", "feed-tooltip-text", translatedLabel);
        tooltip.dataset.i18n = labelKey; 

        wrapper.append(button, tooltip);
        return wrapper;
    }

    function createInlineState(iconClass, message) {
        const node = createNode("div", "feed-state");
        node.append(createIcon(iconClass), createNode("span", "", message));
        return node;
    }

    function renderState(iconClass, message, type = "info") {
        const node = createInlineState(iconClass, message);
        node.classList.toggle("is-error", type === "error");
        postsContainer.replaceChildren(node);
    }

    function updateComposerState() {
        const length = inputArea.value.length;
        if (composerCounter) {
            composerCounter.textContent = `${length}/${MAX_POST_LENGTH}`;
            composerCounter.classList.toggle("is-near-limit", length >= MAX_POST_LENGTH * 0.85);
        }

        postBtn.disabled = !currentUser || isPosting || !inputArea.value.trim() || length > MAX_POST_LENGTH;
    }

    function setPostButtonLoading(isLoading) {
        if (isLoading) {
            postBtn.replaceChildren(
                createIcon("fa-solid fa-spinner fa-spin"),
                document.createTextNode(t("feed_sending", "Sending..."))
            );
        } else {
            postBtn.textContent = t("feed_post_btn", "Post");
        }
        updateComposerState();
    }

    function updateVisibleTimes() {
        postsContainer.querySelectorAll(".time-text[data-ts]").forEach((element) => {
            const timestamp = Number(element.dataset.ts);
            if (!Number.isNaN(timestamp)) {
                element.textContent = formatTimeAgo(timestamp);
            }
        });
    }

    function formatTimeAgo(ms) {
        const seconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
        if (seconds < 10) return t("feed_time_just_now", "Just now");
        if (seconds < 60) return t("feed_time_sec", "{n} sec ago").replace("{n}", seconds);
        if (seconds < 3600) return t("feed_time_min", "{n} min ago").replace("{n}", Math.floor(seconds / 60));
        if (seconds < 86400) return t("feed_time_hrs", "{n} hrs ago").replace("{n}", Math.floor(seconds / 3600));
        if (seconds < 604800) return t("feed_time_days", "{n} days ago").replace("{n}", Math.floor(seconds / 86400));
        return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(ms));
    }

    function timestampToMs(timestamp) {
        if (timestamp?.toMillis) return timestamp.toMillis();
        if (typeof timestamp === "number") return timestamp;
        if (timestamp?.seconds) return timestamp.seconds * 1000;
        return Date.now();
    }

    function showToast(message, type = "info") {
        const toast = document.createElement("div");
        toast.className = `feed-toast${type === "error" ? " is-error" : ""}`;
        toast.textContent = message;
        document.body.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add("is-visible"));
        window.setTimeout(() => {
            toast.classList.remove("is-visible");
            window.setTimeout(() => toast.remove(), 220);
        }, 2600);
    }

    function requireUser() {
        if (currentUser) return true;
        showToast(t("feed_login_required", "Sign in to use Live Vibe."), "error");
        return false;
    }

    // --- DEEP LINKING: SCROLL & GLOW UP ---
    function scrollToHashPostOnce() {
        const hash = window.location.hash;
        if (!hash || !hash.startsWith("#feed-post-")) return;

        const targetId = hash.replace("#", "");
        const target = document.getElementById(targetId);
        
        if (target && !target.dataset.hashFocused) {
            target.dataset.hashFocused = "true";
            
            // Scroll automat pana la postare pe centrul ecranului
            target.scrollIntoView({ block: "center", behavior: "smooth" });
            
            // Aprindem Glow-ul
            target.classList.add("glow-up-animation");
            
            // Dupa 3 secunde se stinge si stergem hash-ul ca sa nu mai faca figuri daca dai refresh
            setTimeout(() => {
                target.classList.remove("glow-up-animation");
                history.replaceState(null, null, ' ');
            }, 3000);
        }
    }
};

function createNode(tagName, className = "", text = "") {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (text !== "") node.textContent = text;
    return node;
}

function createButton(className, text) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    if (text) button.textContent = text;
    return button;
}

function createIcon(className) {
    const icon = document.createElement("i");
    icon.className = className;
    icon.setAttribute("aria-hidden", "true");
    return icon;
}

function getText(value) {
    return typeof value === "string" ? value : "";
}

function cleanName(name, fallback) {
    const cleaned = getText(name).replace(/[\u0000-\u001F\u007F]/g, "").trim();
    return cleaned ? cleaned.slice(0, 48) : fallback;
}

function getAuthorName(data) {
    if (data?.isAnonymous) return cleanName(data.authorName, "Anonymous");
    return cleanName(data?.authorName, "User");
}

function normalizeText(value, maxLength) {
    return getText(value)
        .replace(/\r\n?/g, "\n")
        .replace(/\n{4,}/g, "\n\n\n")
        .trim()
        .slice(0, maxLength);
}

function safeAvatarUrl(value) {
    const raw = getText(value).trim();
    if (!raw) return DEFAULT_AVATAR_URL;

    try {
        const url = new URL(raw, window.location.href);
        if (url.protocol === "http:" || url.protocol === "https:") {
            return url.href;
        }
    } catch {
        return DEFAULT_AVATAR_URL;
    }

    return DEFAULT_AVATAR_URL;
}

function createAnonymousHandle() {
    const value = randomInt(900) + 100;
    return `Anonymous_${value}`;
}

function randomInt(maxExclusive) {
    if (window.crypto?.getRandomValues) {
        const buffer = new Uint32Array(1);
        window.crypto.getRandomValues(buffer);
        return buffer[0] % maxExclusive;
    }
    return Math.floor(Math.random() * maxExclusive);
}

function autoResizeTextarea(textarea) {
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 140)}px`;
}

function postElementId(postId) {
    return `feed-post-${postId}`;
}

function commentsSectionId(postId) {
    return `comments-${postId}`;
}

function commentsListId(postId) {
    return `list-comments-${postId}`;
}

function commentInputId(postId) {
    return `input-comment-${postId}`;
}

function replyContextId(postId) {
    return `reply-context-${postId}`;
}

function safeCall(fn) {
    if (typeof fn === "function") {
        try {
            fn();
        } catch (error) {
            console.warn("Live Feed cleanup warning:", error);
        }
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => window.init_feed(), { once: true });
} else {
    window.init_feed();
}
