/** The two texts a person accepts at sign-up. Keep them in step with what the app really does. */
export default {
  privacy: {
    title: 'Texte de confidentialité',
    intro: 'Ce que Catpa garde et pourquoi, en clair.',
    account: {
      title: 'Compte',
      text: 'Ton adresse e-mail et ton mot de passe servent à te connecter. Le mot de passe n’est pas stocké en clair.',
    },
    profile: {
      title: 'Profil et apparence',
      text: 'Nom d’utilisateur, nom, bio, ville, photo et réglages d’avatar ; tes réglages de confidentialité décident qui les voit.',
    },
    social: {
      title: 'Amis et publications',
      text: 'Amitiés, blocages, publications, commentaires, j’aime, communautés et groupes sont gardés pour que l’app fonctionne.',
    },
    messages: {
      title: 'Messages',
      text: 'Messages et pièces jointes sont sur le serveur pour que les participants puissent les lire. Ils ne sont pas chiffrés de bout en bout. Si un message est signalé, les modérateurs peuvent en voir une copie. La position du téléphone n’est lue qu’une fois, quand tu l’envoies dans un chat ; tu n’es pas suivi.',
    },
    places: {
      title: 'Lieux et événements',
      text: 'Les salons où tu entres, ta position dedans et tes événements sont gardés. Tu peux cacher à tes amis le lieu où tu es. Au cinéma privé, les vidéos s’ouvrent dans le lecteur de YouTube ; la politique de confidentialité de Google s’y applique aussi.',
    },
    games: {
      title: 'Jeux et récompenses',
      text: 'Résultats, classements, niveau, pièces et objets sont gardés. Certains jeux tournent sur un serveur séparé, qui reçoit ton nom de joueur et tes coups.',
    },
    safety: {
      title: 'Sécurité',
      text: 'Signalements, décisions de modération et données de sécurité du compte sont gardés pour enquêter sur les abus.',
    },
    usage: {
      title: 'Données d’usage',
      text: 'Si activé, les écrans utilisés et la vitesse de l’app sont envoyés avec un numéro d’installation aléatoire, jamais ton nom ni tes messages. Tu peux couper cela dans les réglages. Si tu actives les notifications, l’adresse de notification du téléphone est gardée et les textes courts passent par Expo, Apple et Google ; se déconnecter efface l’adresse.',
    },
    bugs: {
      title: 'Problèmes signalés',
      text: 'Si tu appuies sur le bouton de signalement et envoies, l’équipe reçoit une image de l’écran, tes repères, ta note et des infos sur le téléphone et la page (modèle, batterie, type de connexion, vitesse, dernières pages ouvertes). Tu vois l’image avant l’envoi et peux la retirer. L’image est supprimée après 30 jours, le signalement après 180 jours. Le bouton se désactive dans les Réglages.',
    },
    where: {
      title: 'Où c’est gardé',
      text: 'Les données sont chez Supabase, sur des serveurs à Francfort. Elles ne sont pas vendues.',
    },
    deletion: {
      title: 'Suppression',
      text: 'Tu peux supprimer ton compte dans les réglages. Profil, messages, publications et récompenses sont retirés ; signalements et modération restent sans ton nom, et une trace de la suppression, sans aucune de tes données, est gardée un an.',
    },
    choices: {
      title: 'Tes choix',
      text: 'Sur l’écran de confidentialité, tu choisis qui voit ton profil, qui peut t’écrire ou t’inviter, ton statut en ligne, si la recherche te trouve et qui voit le cadre de ton profil.',
    },
  },
  terms: {
    title: 'Conditions d’utilisation',
    intro: 'Les règles pour utiliser Catpa. Dernière mise à jour : 28 décembre 2026.',
    agreement: {
      title: 'Accord',
      text: 'En créant un compte, tu acceptes ces conditions. Sinon, tu peux toujours visiter sans compte.',
    },
    age: {
      title: 'Âge',
      text: 'Il faut au moins 13 ans pour créer un compte. Si tu as moins de 18 ans, lis ces conditions avec un parent ou tuteur et obtiens son accord.',
    },
    account: {
      title: 'Ton compte',
      text: 'Ton compte est personnel et ne se transmet pas. Ne partage pas ton mot de passe. Ne te fais pas passer pour une autre personne ou organisation.',
    },
    conduct: {
      title: 'Conduite',
      text: 'Harcèlement, menaces, haine, contenu sexuel, tout ce qui peut nuire aux enfants, fraude, spam et contenu illégal sont interdits. Ne partage pas d’informations privées d’autrui sans permission.',
    },
    content: {
      title: 'Ce que tu partages',
      text: 'Tes textes, photos et vidéos t’appartiennent et tu en es responsable. Tu nous autorises à les stocker et à les montrer aux personnes que tu choisis, pour que l’app fonctionne. N’envoie rien que tu n’as pas le droit de partager.',
    },
    fairPlay: {
      title: 'Jeux',
      text: 'Tricher, fausser les résultats et abuser du système sont interdits. Résultats et récompenses obtenus en trichant peuvent être repris.',
    },
    coins: {
      title: 'Pièces et objets',
      text: 'Pièces, jetons et objets ne servent que dans l’app. Ils n’ont aucune valeur réelle, ne s’échangent pas contre de l’argent et ne se vendent pas hors de l’app.',
    },
    weddings: {
      title: 'Mariages',
      text: 'Les mariages dans l’app sont symboliques, sans effet légal.',
    },
    safety: {
      title: 'Signalements et mesures',
      text: 'Tu peux signaler qui enfreint les règles et bloquer qui tu veux. Le contenu fautif peut être retiré, un compte peut être limité ou fermé. Tu peux contester une décision dans l’app.',
    },
    service: {
      title: 'Le service',
      text: 'Catpa est encore en développement. Des fonctions peuvent changer ou disparaître et le service peut s’interrompre. Nous ne pouvons pas garantir qu’il marche toujours sans erreur. Tes droits légaux ne changent pas.',
    },
    ending: {
      title: 'Partir',
      text: 'Tu peux supprimer ton compte à tout moment dans les réglages. La note de confidentialité dit ce qui est supprimé.',
    },
    changes: {
      title: 'Modifications',
      text: 'Ces conditions peuvent changer. Le texte en vigueur est toujours sur cette page.',
    },
  },
} as const;
