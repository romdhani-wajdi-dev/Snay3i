# Projet Sna3i

## 1. Introduction
Le projet **Snay3i** (Artisans) est une application mobile conçue pour mettre en relation directe des prestataires de services (artisans, techniciens, etc.) et des clients potentiels. L'objectif est de simplifier la recherche et la réservation de services à domicile ou en atelier.

## 2. Objectifs du Projet
*   Offrir une plateforme intuitive pour la recherche de services.
*   Permettre aux prestataires de gérer leur profil et leurs réservations.
*   Faciliter la prise de rendez-vous via une interface de géolocalisation.

## 3. Acteurs du Système
*   **Utilisateur (Client)** : Personne recherchant un service. Il peut parcourir les catégories, voir les prestataires sur une carte, consulter les profils et effectuer des réservations.
*   **Prestataire (Professionnel)** : Personne offrant ses services. Il gère son profil (nom, métier, description, tarifs), ses disponibilités et ses demandes de réservation.
*   **Administrateur** : Gère les utilisateurs, les services et veille au bon fonctionnement de la plateforme.

## 4. Cas d'Utilisation (Use Cases)

### UC-01 : Authentification et Profil
*   **Description** : Permet à l'utilisateur de se créer un compte ou de se connecter via Firebase.
*   **Acteurs** : Client, Prestataire.
*   **Fonctionnalités** : Inscription, Connexion, Modification du profil.

### UC-02 : Recherche de Services
*   **Description** : Le client recherche un service par nom ou par catégorie.
*   **Acteurs** : Client.
*   **Fonctionnalités** : Filtrage par catégories (Plomberie, Électricité, Nettoyage, etc.), Recherche textuelle.

### UC-03 : Localisation sur Carte (Map)
*   **Description** : Visualisation des prestataires disponibles autour de la position actuelle.
*   **Acteurs** : Client.
*   **Fonctionnalités** : Affichage des marqueurs sur la carte, Sélection d'un prestataire via la carte.

### UC-04 : Réservation de Service (Booking)
*   **Description** : Processus de demande de service auprès d'un prestataire.
*   **Acteurs** : Client, Prestataire.
*   **Fonctionnalités** : Choix de la date et de l'heure, Envoi d'une demande, Notification de confirmation/refus.

### UC-05 : Gestion des Services (Espace Prestataire)
*   **Description** : Le prestataire définit ses compétences et ses tarifs.
*   **Acteurs** : Prestataire.
*   **Fonctionnalités** : Ajout/Modification du métier et du prix horaire.

### UC-06 : Gestion des Notifcations
*   **Description** : Système d'alerte pour les mises à jour des réservations.
*   **Acteurs** : Client, Prestataire.
*   **Fonctionnalités** : Réception de notifications push ou In-App pour les nouvelles demandes et les changements de statut.

## 5. Spécifications Techniques
*   **Frontend** : React Native (JavaScript/TypeScript).
*   **Backend** : Firebase (Authentication, Firestore Database, Storage).
*   **Cartographie** : React Native Maps.
*   **Icônes** : Lucide React Native.

## 6. Diagramme des Cas d'Utilisation (Conceptuel)
*   Le **Client** <<étend>> la recherche vers la **Réservation**.
*   Le **Prestataire** <<gère>> son **Profil** et les **Réservations** reçues.

## 7. Nouvelles Fonctionnalités (Modernisation Phase 2)
Cette phase a apporté des améliorations majeures en termes d'expérience utilisateur et de robustesse :

*   **Gestion Avancée des Réservations** : Mise en place de plages horaires dynamiques par heure (08:00 - 18:00) offrant plus de flexibilité aux clients.
*   **Système de Gestion Client** : Nouvel écran "Mes Réservations" permettant aux clients d'annuler ou de reprogrammer leurs demandes directement.
*   **Synchronisation Globale des Notifications** : Suppression intelligente des badges de notification (cloches) sur tous les écrans dès qu'une réservation est traitée.
*   **Rappels Automatiques (Notifee)** : Programmation de notifications locales 24 heures avant chaque prestation pour réduire les rendez-vous manqués.
*   **Dashbord de Statistiques Dynamiques** : Affichage en temps réel du nombre de jobs terminés, des services actifs et du calcul automatique de la note moyenne sur le profil.
*   **Centre Financier & Historique** : Nouvel écran de suivi des paiements séparant les revenus reçus (en tant que pro) et les dépenses effectuées (en tant que client).
*   **Système de Favoris Premium** : Interface haut de gamme pour sauvegarder et accéder rapidement à ses prestataires préférés depuis le profil.
*   **Sécurité & Stabilité Accrues** : Migration vers `XMLHttpRequest` pour des uploads d'images stables sur Android et durcissement des règles de sécurité Firebase (Firestore & Storage).

