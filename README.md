# Plateforme de gestion d’un centre de formation
React, React Router, Ant Design, Axios, Node.js, Express, MySQL, Socket.IO.

## Prérequis
Node.js 18+ et MySQL démarré (XAMPP convient). La base et les données de démo sont créées au premier lancement.
Mot de passe MySQL : modifier `cfg` dans server/index.js.

## Lancer (2 terminaux)
    cd server && npm install && npm start
    npm install && npm run dev        (à la racine)

## Comptes
- admin@centre.ma / admin123
- ahmed@centre.ma / ahmed123 (formateur) ; sara@centre.ma / sara123 (en attente)
- yassine@mail.ma / yassine123 (apprenant)

## Démo de la présence
Un onglet formateur et un onglet apprenant inscrit « À distance » : Suivi des séances > Lancer la vérification.

## Réinitialiser
    DROP DATABASE centre_formation;
