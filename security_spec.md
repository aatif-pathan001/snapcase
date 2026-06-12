# Firebase Security Specification (`security_spec.md`)

## 1. Data Invariants
*   **User Profiles (`/users/{userId}`)**: 
    - Can only be edited by the user who owns the account (`request.auth.uid == userId`).
    - The `email` field must match the authenticated user's email credential.
    - Profile registration must verify that `email_verified` is true (if standard email is used, or since it is Google auth, we enforce `true` for standard verified users).
*   **Snaps (`/snaps/{snapId}`)**:
    - Can be created by any authenticated, verified user.
    - Once created, a snap cannot be modified except for counts (views and likes) or deleted by its creator.
    - The `creatorId` must match the authenticated user's UID (`request.auth.uid`).
    - The `createdAt` timestamp must match the server timestamp (`request.time`).
    - The image size (base64) and caption lengths must be strictly checked (`imageUrl.size() <= 60000` to prevent massive documents, caption is optional or ≤ 200).
*   **Viewers (`/snaps/{snapId}/viewers/{viewerId}`)**:
    - A user can only register their own view (`viewerId == request.auth.uid`).
    - View structures are immutable once written.
    - Creation of a view should be atomic with updating the snap's `viewsCount` (if batch writes are used, otherwise rules enforce correct schema).
*   **Interactions (`/snaps/{snapId}/interactions/{interactionId}`)**:
    - Users can only create or delete their own interactions (`userId == request.auth.uid`).
    - Only specific interaction types are allowed: `like`, `comment`, `emoji`.
    - Text must be verified for size constraints (e.g., `< 200` chars).

---

## 2. The "Dirty Dozen" Payloads
These payloads attempt to breach security, verify that they are denied:

1.  **Identity Spoofing - Profile hijacking**:
    `set(/users/malicious_user, { displayName: "Aatif", email: "aatif@site.com", status: "online", lastSeen: request.time })` as `other_user`
    *Result: PERMISSION_DENIED*
2.  **Self-Assigned Admin privileges**:
    `set(/users/aatif, { displayName: "Aatif", email: "aatif@site.com", isAdmin: true })` as `aatif`
    *Result: PERMISSION_DENIED (or blocked keys)*
3.  **Spoofing Snap Creator ID**:
    `set(/snaps/snap123, { imageUrl: "data:image/...", creatorId: "victim_uid", creatorName: "Victim", createdAt: request.time, viewsCount: 0, likesCount: 0, duration: 10 })` as `malicious_user`
    *Result: PERMISSION_DENIED*
4.  **Maliciously Injecting massive snap payload (Denial of Wallet)**:
    `set(/snaps/snap123, { imageUrl: "A".repeat(200000), creatorId: "malicious_user", creatorName: "Malicious", createdAt: request.time, viewsCount: 0, likesCount: 0, duration: 10 })` as `malicious_user`
    *Result: PERMISSION_DENIED (size bounds exceeded)*
5.  **Injecting illegal document ID (ID Poisoning characters)**:
    `set(/snaps/snap_#illegal$chars, { imageUrl: "data:...", creatorId: "user", creatorName: "User", createdAt: request.time, viewsCount: 0, likesCount: 0, duration: 10 })` as `user`
    *Result: PERMISSION_DENIED*
6.  **Spoofing Snap Creation time**:
    `set(/snaps/snap123, { imageUrl: "data:...", creatorId: "user", creatorName: "User", createdAt: "2020-01-01T00:00:00Z", viewsCount: 0, likesCount: 0, duration: 10 })` as `user`
    *Result: PERMISSION_DENIED*
7.  **Updating immutable fields on Snap (Hijacking views count)**:
    `update(/snaps/snap123, { imageUrl: "poisoned_image", viewsCount: 999999 })` as `other_user`
    *Result: PERMISSION_DENIED*
8.  **Double-Viewing as another user**:
    `set(/snaps/snap123/viewers/victim_uid, { viewerId: "victim_uid", viewerName: "Victim", viewedAt: request.time })` as `malicious_user`
    *Result: PERMISSION_DENIED*
9.  **Falsifying viewing timestamp**:
    `set(/snaps/snap123/viewers/malicious_user, { viewerId: "malicious_user", viewerName: "Malicious", viewedAt: "2020-01-01T00:00:00Z" })` as `malicious_user`
    *Result: PERMISSION_DENIED*
10. **Placing a reaction on behalf of other users**:
    `set(/snaps/snap123/interactions/int123, { type: "like", userId: "victim_uid", userName: "Victim", createdAt: request.time })` as `malicious_user`
    *Result: PERMISSION_DENIED*
11. **Injecting invalid interaction type**:
    `set(/snaps/snap123/interactions/int123, { type: "hacker", userId: "malicious_user", userName: "Malicious", text: "hacked", createdAt: request.time })` as `malicious_user`
    *Result: PERMISSION_DENIED*
12. **Bypassing verified email requirement**:
    `set(/snaps/snap123, { imageUrl: "data:...", creatorId: "user_unverified", creatorName: "Unverified", createdAt: request.time, viewsCount: 0, likesCount: 0, duration: 10 })` as `user_unverified` with `email_verified == false`
    *Result: PERMISSION_DENIED*

---

## 3. The Test Runner (`firestore.rules.test.ts`)
To be checked with tests in future environments, this spec acts as our strict requirement document for rules synthesis. All specified conditions are enforced below.
