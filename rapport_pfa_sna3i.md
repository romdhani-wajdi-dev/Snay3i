# Rapport de Projet de Fin d'Année (PFA) : Application "Sna3i"

## 1. Introduction Générale

### 1.1. Contexte du projet
Avec l'évolution rapide des technologies mobiles et la digitalisation des services, la mise en relation entre les prestataires de services manuels (artisans, techniciens, plombiers, etc.) et les clients nécessite des plateformes rapides et fiables. Trouver un artisan de confiance en cas de besoin (panne, réparation) est souvent un processus lent qui repose sur le bouche-à-oreille traditionnel.

### 1.2. Problématique
Comment faciliter la recherche, la mise en relation, et la réservation de services artisanaux de manière rapide, sécurisée et transparente tout en garantissant la qualité des interventions ?

### 1.3. Solution proposée (Sna3i)
Le projet **"Sna3i"** est une application mobile qui sert d'intermédiaire direct entre les clients et les artisans. Elle offre un système de réservation, une messagerie en temps réel, un système d'évaluation, et un tableau de bord d'administration web pour la modération globale du système.

---

## 2. Spécification des Besoins

### 2.1. Les Acteurs du Système
1. **Le Client :** L'utilisateur qui cherche un service. Il peut parcourir les profils, réserver un artisan, discuter via le chat, et laisser un avis.
2. **L'Artisan (Sna3i) :** Le prestataire de service. Il reçoit les demandes, peut les accepter ou les refuser, interagir avec le client, et gérer son portfolio/profil.
3. **L'Administrateur :** Le gestionnaire de la plateforme (via le Web Admin Panel). Il surveille les activités, bannit les utilisateurs malveillants, et gère les statistiques globales.

### 2.2. Besoins Fonctionnels
- **Authentification :** Inscription et connexion sécurisées pour les clients et les artisans.
- **Gestion des Profils :** Création et modification des profils avec photo (Upload d'Avatar).
- **Système de Réservation (Booking) :** Demande de service par le client et validation par l'artisan.
- **Communication Temps Réel :** Messagerie instantanée (Chat) avec support d'envoi d'images.
- **Système d'Évaluation :** Possibilité de noter (Rating) et de commenter l'artisan après l'intervention.
- **Notifications Push :** Alertes en temps réel même lorsque l'application est fermée ou en arrière-plan.
- **Modération (Admin) :** Bannissement des utilisateurs et gestion des accès en temps réel.

### 2.3. Besoins Non-Fonctionnels
- **Performance :** L'application doit être fluide, notamment avec une navigation gestuelle avancée ("Swipe-to-Flow") sans latence.
- **Disponibilité :** La base de données doit assurer une haute disponibilité et une synchronisation en temps réel (via Firebase).
- **Sécurité :** Sécurisation des données via les règles Firestore (Security Rules) et authentification robuste pour protéger les données personnelles.

---

## 3. Architecture et Conception

### 3.1. Architecture globale
Le système adopte une architecture Cloud moderne centralisée :
- **Frontend Mobile :** Application client multiplateforme (Android/iOS).
- **Frontend Web (Admin) :** Application Web hébergée sur le Cloud.
- **Backend as a Service (BaaS) :** Gestion de la logique serveur, de la base de données et des notifications assurée par l'infrastructure Firebase.

### 3.2. Modèle de Données (NoSQL)
La base de données (Firestore) est structurée en plusieurs collections principales :
- `users` : Stocke les informations des clients et des artisans (Rôle, Nom, Contact, état de bannissement `isBanned`, note moyenne).
- `bookings` : Gère l'historique et le statut des réservations (En attente, Accepté, Refusé).
- `chats` / `messages` : Gère les conversations et les messages texte/image échangés.
- `reviews` : Stocke les évaluations et commentaires laissés par les clients pour les artisans.

---

## 4. Choix Technologiques et Outils

### 4.1. Technologies Front-End (Mobile & Web)
- **React Native :** Framework principal pour le développement de l'application mobile (iOS et Android) à partir d'un seul code source.
- **React Navigation :** Utilisé pour la gestion complexe de la navigation (Swipe-to-Flow, Stack Navigation).
- **React JS :** Framework utilisé pour développer le tableau de bord d'administration (Web Admin Panel).

### 4.2. Technologies Back-End & Hébergement
- **Firebase Authentication :** Pour la gestion sécurisée des connexions.
- **Cloud Firestore :** Base de données NoSQL en temps réel orientée documents.
- **Firebase Cloud Messaging (FCM) :** Pour l'envoi asynchrone des notifications Push.
- **Firebase Cloud Storage :** Pour le stockage des fichiers médias (Photos de profil, images uploadées dans le chat).
- **Vercel :** Plateforme d'hébergement cloud ultra-rapide utilisée pour déployer et rendre accessible le Web Admin Panel de manière continue (CI/CD).

---

## 5. Conclusion Générale et Perspectives

Le projet **Sna3i** a permis de concevoir et développer une solution complète répondant à un besoin réel de digitalisation des services artisanaux. L'intégration de technologies modernes comme React Native et Firebase a garanti la création d'une plateforme performante, sécurisée et réactive en temps réel.

**Perspectives d'évolution futures :**
- Intégration d'une passerelle de paiement en ligne (ex: Paiement par carte bancaire ou mobile money).
- Ajout d'un système de géolocalisation sur carte pour trouver les artisans les plus proches (intégration Google Maps API).
- Mise en place d'un système de vérification d'identité (KYC - Know Your Customer) pour les artisans afin de renforcer la confiance et la sécurité des clients.
