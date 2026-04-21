# Sna3i - The Premier Mobile Service Marketplace

Sna3i (صنايعي) is a comprehensive dual-sided marketplace application built with React Native and Firebase. It bridges the gap between verified service providers and potential clients requesting on-demand home and technical services. 

## 1. Project Overview & Objectives
The primary goal of the Sna3i ecosystem is to digitize and professionalize the local service industry by providing a transparent, trust-based micro-economy. 
- **For Clients:** A frictionless way to discover top-rated professionals nearby, negotiate via live chat, and manage bookings across dynamic hours. 
- **For Providers:** A robust CRM tool to manage service listings, track reputation, and communicate safely without upfront listing fees.

## 2. Core Actors
*   **User (Client)**: Can browse services, view the interactive Map, initiate Bookings, send images in chat, and rate the trustworthiness of Providers.
*   **Provider (Professional)**: Dedicated mode to construct portfolios, accept/reject bookings (costing 1 internal Coin per acceptance), and rate Clients to build a universal Client Trust Index.
*   **Administrator**: Monitors all operations via a high-performance Vercel Dashboard, manages user balances, and processes permanent server-side platform bans.

## 3. High-Level Features & Use Cases (UC)

### UC-01: Hybrid Identity & Authentication
- **Dual User Mode**: All users exist on the same platform; switching to "Provider Mode" simply enables the professional dashboard.
- **Strict Verification**: Mandatory Phone Number and Email Verification gate access to the main application mechanics.

### UC-02: Micro-Transaction Economy
- **Coin System**: Providers use "Coins" to actively accept clients. 
- **Recharge/Refund Engine**: Providers request coin top-ups through the app which admins approve. If a Provider rejects a Booking after initial conversation, the app flags the interaction for an automated Refund to protect gig economics.

### UC-03: Real-Time Chat & Multimedia
- **Cloud Chat**: Seamless bi-directional messaging unlocking instantly upon a Provider accepting a booking. 
- **Media Uploads**: Built-in support to shoot images right from the user galleys entirely through Firebase Storage rendering dynamically in aesthetic chat bubbles.

### UC-04: Deep Trust Index
- **Two-Way Ratings**: Clients rate providers out of 5 stars causing instantaneous Global Average computations. 
- **As A Client Index**: Providers rate the behavior of Clients after job completion (Trustworthy, Average, Unreliable), exposing bad-faith actors to the community.

### UC-05: Advanced Navigation
- **Swipe-to-Flow**: The application breaks standard Stack paradigms using `@react-navigation/material-top-tabs`, granting absolute fluid swiping between the core "Home," "Manage," "Chat", and "Profile" hubs without utilizing buttons.
- **Universal Back Gestures**: Gesture Response Distances are mathematically unlocked across UI to allow effortless swiping backwards from the dead-center of your screen across all nest interactions.

### UC-06: Autonomous Push Notifications
- **Vercel Push Hook**: Re-routes Firebase Messaging requests through a secure Node.js proxy environment ensuring strict encapsulation of FCM Server Keys.
- **Background Execution**: Overrides Android dormant states via direct Notifee Background Listeners generating fully localized dynamic "Heads Up" alerts even if the system is manually killed.

---

## 4. Development Sprints & Subtasks

### Sprint 1: Architecture & Foundation Setup
- `[x]` Scaffold React Native environment (`react-native-screens`, `reanimated`, Context APIs).
- `[x]` Configure Android/iOS dual builds utilizing `gradlew assembleRelease`.
- `[x]` Bootstrap Firebase Services (Auth, Firestore, Cloud Storage).
- `[x]` Develop `EmailVerification.js` gating and secure password hashing.

### Sprint 2: The Core Booking & Mapping Lifecycle
- `[x]` Implement MapBox/Google Maps integration clustering Providers physically around the Client.
- `[x]` Generate `ClientBookingsScreen.js` to dispatch dynamic hourly requests.
- `[x]` Integrate Dual-Action accept/reject buttons for incoming gig requests spanning real-time Firestore listeners.

### Sprint 3: The Sna3i Economy & Moderation
- `[x]` Develop the Coin Infrastructure. (Deduct 1 coin upon accepting a booking).
- `[x]` Construct the Vercel-hosted Web Admin Dashboard (`vercel_backend/`).
- `[x]` Formulate the **Blacklist** mechanic: Allow Admins to flag abusive interactions writing globally into the Firebase Ruleset actively terminating active sessions on devices.

### Sprint 4: Performance, UX Polish, & Push Services
- `[x]` Refactor all layout engines to replace heavily-nested horizontal `ScrollViews` with highly optimized `FlatLists`.
- `[x]` Strip legacy emoji-icons swapping them with high performance `lucide-react-native` vectors to prevent cross-OS rendering artifacts.
- `[x]` Introduce Vercel API `/sendPush` to beam silent data notifications.
- `[x]` Write robust `notifee` Listeners intercepting closed-app network events to render localized `AndroidImportance.HIGH` drop-downs.

### Sprint 5: Multimedia Chat & Swipe Navigation Edge
- `[x]` Inject `react-native-image-picker` to directly hook into Firebase Storage allowing Clients + Providers to trade job reference photos in conversations.
- `[x]` Overhaul entire Routing Engine bypassing legacy structures to mount `SwipeHub` Top Tab routing.
- `[x]` Implement "Mock Client" rendering to prevent `ProfileDetailScreen.js` drops when checking a regular client's reputation from the Chat interface.
- `[x]` Add discrete "Rate this Client" injection in Professional viewer modes.

## 5. Technical Stack Overview
- **Core Platform**: React Native 0.84 with full Hermes/Worklets support.
- **Backend Infrastructure**: Firebase 11 (NoSQL Firestore, Storage, Messaging).
- **Navigation Runtime**: `@react-navigation` suite mixed featuring specialized Stack interpolations + native Pager View architectures.
- **State Automation**: Context API and localized deferred Interaction Managers.
- **Microservice Layer**: Next.js App directory logic running strictly via Vercel Edge endpoints to fire FCM POST requests securely.
