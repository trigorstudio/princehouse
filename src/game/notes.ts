/**
 * Registre générique des notes/feuilles lisibles en jeu.
 * Le lore de Prince House vit ici : chaque note a un titre et un corps de texte.
 */
export interface NoteContent {
  id: string;
  title: string;
  paragraphs: string[];
}

export const NOTE_REGISTRY: Record<string, NoteContent> = {
  castle_hint: {
    id: 'castle_hint',
    title: 'Feuille posée sur la table',
    paragraphs: [
      '« Parmi tous les bouquins de la bibliothèque, il faut retirer le bouquin vert. C’est là que se trouve de quoi ouvrir le coffre. »',
    ],
  },

  ph_intro_letter: {
    id: 'ph_intro_letter',
    title: 'Lettre froissée du Prince',
    paragraphs: [
      '« Ils ont pris mon cœur cette nuit. Le mage noir est venu et ne m’a laissé que ce corps vide.',
      'On dit qu’il a fui vers le centre du monde. Les serviteurs ont peur de sortir. Moi non. Je descendrai de cette tour, je traverserai les plaines, et je le trouverai.',
      'Sans cœur je ne vis que d’emprunt. Tant pis. Je le reprendrai. »',
    ],
  },

  ph_mine_note: {
    id: 'ph_mine_note',
    title: 'Note du mineur',
    paragraphs: [
      '« Jour 40. La veine est morte depuis longtemps, mais le contremaître nous force à creuser toujours plus profond. Il dit que quelque chose l’appelle en dessous.',
      'Jour 43. Les hommes partent un à un. Leurs corps restent là, mais ils se relèvent la nuit. Je pars demain, j’abandonne tout — même ma pioche. Qu’elle serve à un autre.',
      'Il ne reste plus que les chauves-souris et les os. »',
    ],
  },

  ph_tomb_note: {
    id: 'ph_tomb_note',
    title: 'Stèle du gardien',
    paragraphs: [
      '« Ici repose le dernier gardien de la lignée des bâtisseurs. Sa clé ouvre le temple de la Forêt ancienne, où la nature reprend ce que les hommes abandonnent.',
      'Voyageur, si tu lis ces mots, c’est que tu as trouvé le passage que nous croyions secret. Prends la clé. Le temple garde des bottes forgées dans la pierre noire — elles seules bravent le feu de la montagne. »',
    ],
  },

  ph_temple_note: {
    id: 'ph_temple_note',
    title: 'Inscription du sanctuaire',
    paragraphs: [
      '« Les bottes d’obsidienne furent taillées dans le cœur refroidi de la montagne de feu. Elles ne craignent ni la lave, ni la braise, ni la cendre brûlante.',
      'Celui qui les portera marchera sur le fleuve de feu comme sur un chemin de terre. Que ce don serve à retrouver ce qui fut volé. »',
    ],
  },

  ph_bridge_note: {
    id: 'ph_bridge_note',
    title: 'Pierre du pont',
    paragraphs: [
      '« Le pont fut rompu par les bâtisseurs eux-mêmes, pour sceller la voie du marais. Seuls les élus portant le don du ciel pourront le franchir.',
      'On raconte que les Ruines célestes, au nord des plaines, gardent le souvenir des hommes qui marchaient deux fois dans les airs. »',
    ],
  },

  ph_ice_note: {
    id: 'ph_ice_note',
    title: 'Stèle gelée',
    paragraphs: [
      '« Voyageur — sous cette glace dort la route des anciens. Seule la lumière qui transperce peut l’ouvrir.',
      'Au-delà, le sanctuaire descend vers le Cœur du monde. Là-bas bat ce qui te fut volé. Mais sache-le : rien de bon ne t’attend au bout. »',
    ],
  },

  ph_ending_take: {
    id: 'ph_ending_take',
    title: 'Arracher ton cœur',
    paragraphs: [
      'Tes doigts se referment sur le cœur. Il bat encore — pour toi, pour ce monde, impossible de savoir.',
      'Tu tires. Les veines de lumière se rompent une à une. Le monde tremble. Au loin, les plaines se fendillent, la mer se retire, le ciel s’éteint comme une braise.',
      'Ton cœur bat dans ta poitrine pour la première fois depuis longtemps. Tu es vivant. Il n’y a plus personne pour le voir.',
      'FIN — Le monde est mort. Le prince survit seul dans les ruines.',
    ],
  },

  ph_ending_leave: {
    id: 'ph_ending_leave',
    title: 'Laisser ton cœur au monde',
    paragraphs: [
      'Ta main se retire doucement. Le cœur continue de battre, là, dans son autel de lumière — pour les plaines, pour la forêt, pour tout ce qui vit.',
      'Tu t’assieds contre la pierre froide. Le battement s’éloigne, comme une mère qui quitte la chambre de son enfant endormi.',
      'Le monde vivra. C’est toi qui t’éteins, sans haine, sans regret. Peut-être était-ce ça, être prince.',
      'FIN — Le prince s’endort. Le monde bat encore.',
    ],
  },

  ph_station_note: {
    id: 'ph_station_note',
    title: 'Journal de la station',
    paragraphs: [
      '« Jour 34. Le gaz qui monte des fonds tue tout ce qui respire. Nous avons scellé le scaphandre prototype dans le laboratoire — avec lui, un homme peut descendre là où l’eau et le poison se mélangent.',
      'Jour 41. Le phare au nord-ouest brille encore, alors que personne ne l’entretient. Si vous lisez ceci : prenez le scaphandre. Et ne restez pas. »',
    ],
  },

  ph_ruins_note: {
    id: 'ph_ruins_note',
    title: 'Tablette céleste',
    paragraphs: [
          '« Ici les astrologues marchaient entre les étoiles. Leur don : sauter une fois, puis sauter encore, porté par le vent du ciel.',
          'L’épreuve n’est pas la force mais la persévérance : celui qui gravit la spirale de pierre mérite le don. Prends-le, et que le vide ne t’arrête plus jamais. »',
        ],
      },

      ph_excalibur_note: {
        id: 'ph_excalibur_note',
        title: 'Dernière volonté d’un chevalier',
        paragraphs: [
          '« Je me suis assis contre cet arbre il y a trois jours. La lame est là, à quelques pas, plantée dans la pierre comme un roi dans son trône.',
          'J’ai essayé. Elle n’a pas bougé d’un doigt. J’ai cru que c’était la poigne, alors j’ai serré jusqu’au sang. Rien.',
          'Puis j’ai compris : ce n’est pas le bras qui la soulève. Seul celui qui a triomphé de cent adversaires pourrait avoir la force pour Excalibur — cent vaincus, pas cent frappés. Le royaume ne se donne pas à un homme, il se donne à celui qui l’a mérité.',
          'Je n’en ai vaincu que soixante-trois. Qu’un autre s’assoie ici quand il aura fini son compte. »',
        ],
      },
    };

export function getNoteContent(id: string | null): NoteContent {
  if (id && NOTE_REGISTRY[id]) return NOTE_REGISTRY[id];
  return NOTE_REGISTRY.castle_hint;
}
