import type { Dict } from '../../core/i18n/i18n';

// Clé = texte français exact utilisé dans le code ; valeur = traduction.
// Fil d'actualité, publications, commentaires, stories, enregistrements, réactions, avant / après.
export default {
  // Colonne de gauche du fil
  'Trouver un artisan': 'لوّج على صنايعي',
  'Demandes de travaux': 'طلبات الخدمة',
  'Agenda': 'الأجندة',
  'Tableau de bord': 'لوحة التحكم',
  'Profil professionnel': 'البروفيل المهني',
  'Vérification': 'التوثيق',
  'Administration': 'الإدارة',
  'Créer un compte': 'اعمل كونت',
  'Vos raccourcis métiers': 'اختصارات الصنايع',
  'Tous les métiers': 'الصنايع الكل',
  'Voir moins': 'شوف أقل',
  'Ville': 'المدينة',
  'YedPro · Artisans de Tunisie © 2026': 'YedPro · صنايعية تونس © 2026',

  // Fil
  'Filtré par': 'مفروز حسب',
  'Tout effacer': 'امسح الكل',
  'Quoi de neuf, {name} ?': 'شنوّة الجديد يا {name}؟',
  'Quoi de neuf ?': 'شنوّة الجديد؟',
  'Photo/vidéo': 'تصويرة/فيديو',
  'Photo ou vidéo': 'تصويرة ولا فيديو',
  'Réalisation': 'خدمة',
  'Texte coloré': 'كتابة ملوّنة',
  'De quels travaux avez-vous besoin, {name} ?': 'شنوّة الخدمة اللي تستحقها يا {name}؟',
  'De quels travaux avez-vous besoin ?': 'شنوّة الخدمة اللي تستحقها؟',
  'Demande de travaux': 'طلب خدمة',
  'Publier une demande de travaux': 'انشر طلب خدمة',
  'Bienvenue sur YedPro': 'مرحبا بيك في YedPro',
  'Connectez-vous pour suivre des artisans, commenter leurs réalisations et demander des devis.':
    'ادخل باش تتابع الصنايعية، تعلّق على خدمتهم وتطلب دوفيات.',
  'Créer une story': 'اعمل ستوري',
  'Les stories des artisans apparaîtront ici': 'الستوريات متاع الصنايعية باش يطلعو هوني',
  'Artisans que vous pourriez suivre': 'صنايعية تنجم تتابعهم',
  'Retirer': 'نحّي',
  '{n} publications masquées.': {
    one: 'تخبّى بوست واحد.', two: 'تخبّاو زوز بوستات.', few: 'تخبّاو {n} بوستات.', other: 'تخبّاو {n} بوست.'
  },
  'Aucune publication': 'ما فمّا حتى بوست',
  'Aucune réalisation ne correspond à ces filtres pour le moment.': 'توّا ما فمّا حتى خدمة تمشي مع الفرز هذا.',
  'Effacer les filtres': 'امسح الفرز',
  'Publication masquée. Vous verrez moins de publications de ce type.': 'البوست تخبّى. باش تشوف بوستات كيفو أقل.',

  // Créer une publication
  'Créer une publication': 'اعمل بوست',
  'Public · Réalisation': 'للعموم · خدمة',
  'Quoi de neuf, {name} ? (@ une personne, # un sujet)': 'شنوّة الجديد يا {name}؟ (@ شخص، # موضوع)',
  'Sans fond': 'بلا خلفية',
  'Fond {id}': 'خلفية {id}',
  'Déposez vos photos / vidéos ici': 'سيّب التصاور / الفيديوات هوني',
  'Métier': 'الصنعة',
  'Choisir…': 'اختار…',
  'Ajouter à votre publication': 'زيد للبوست متاعك',
  'Photo / Vidéo': 'تصويرة / فيديو',
  'Publication…': 'قاعد ينشر…',

  // Publication (carte)
  'a partagé une publication.': 'شارك بوست.',
  "d MMMM 'à' HH:mm": 'd MMMM، HH:mm',
  'Plus d’options': 'خيارات أخرى',
  'Masquer la publication': 'خبّي البوست',
  'Retirer des enregistrements': 'نحّيه من المحفوظات',
  'Enregistrer la publication': 'سجّل البوست',
  'Retirer de vos éléments enregistrés.': 'نحّيه من الحاجات اللي سجّلتهم.',
  'Ajouter à vos éléments enregistrés.': 'زيدو للحاجات اللي سجّلتهم.',
  'Voir le profil de {name}': 'شوف البروفيل متاع {name}',
  'Voir moins de publications similaires.': 'شوف بوستات كيفو أقل.',
  'Signaler la publication': 'بلّغ على البوست',
  'Nous ne dirons pas à {name} qui l’a signalée.': 'ما باش نعلمو {name} شكون اللي بلّغ.',
  'Bloquer {name}': 'بلوكي {name}',
  'Vous ne pourrez plus vous voir ni vous contacter.': 'ما عادش تنجمو تشوفو بعضكم ولا تحكيو مع بعضكم.',
  'Supprimer la publication': 'فسّخ البوست',
  '{n} commentaires': { one: 'تعليق واحد', two: 'زوز تعليقات', few: '{n} تعليقات', other: '{n} تعليق' },
  '{n} partages': { one: 'مشاركة وحدة', two: 'زوز مشاركات', few: '{n} مشاركات', other: '{n} مشاركة' },
  'Réactions': 'التفاعلات',
  'Commenter': 'علّق',
  'Devis': 'دوفي',
  'Publication de {name}': 'البوست متاع {name}',
  'Vous': 'إنتِ',
  'Vous et {n} autres personnes': {
    one: 'إنتِ وواحد آخر', two: 'إنتِ وزوز أخرين', few: 'إنتِ و{n} أخرين', other: 'إنتِ و{n} أخرين'
  },
  '{n} réactions': { one: 'تفاعل واحد', two: 'زوز تفاعلات', few: '{n} تفاعلات', other: '{n} تفاعل' },
  'Publication retirée de vos enregistrements.': 'البوست تنحّى من المحفوظات.',
  'Publication enregistrée.': 'البوست تسجّل.',
  'Voir': 'شوف',
  'Action impossible pour le moment.': 'ما نجمناش نعملوها توّا.',
  'Lien copié dans le presse-papiers.': 'الرابط تنسخ.',
  'Impossible de masquer cette publication.': 'ما نجمناش نخبّيو البوست هذا.',
  'Supprimer définitivement cette publication ?': 'تحب تفسّخ البوست هذا بالكلّ؟',
  'Publication supprimée.': 'البوست تفسّخ.',
  'Suppression impossible.': 'ما نجمناش نفسّخوه.',

  // Réactions
  'J’aime': 'عجبني',
  'J’adore': 'حبّيتو',
  'Bravo': 'برافو',
  'Haha': 'هاها',
  'Wouah': 'واو',
  'Triste': 'حزّني',

  // Commentaires
  'Chargement des commentaires…': 'التعليقات قاعدة تتحمّل…',
  'Aucun commentaire pour l’instant': 'ما فمّا حتى تعليق للتوّ',
  'Soyez le premier à commenter.': 'كون إنتِ الأوّل اللي يعلّق.',
  'Signaler': 'بلّغ',
  'Écrivez un commentaire… (@ pour mentionner)': 'اكتب تعليق… (@ باش تذكر حد)',
  'Connectez-vous': 'ادخل',
  'pour commenter.': 'باش تعلّق.',
  'Impossible de publier ce commentaire.': 'ما نجمناش ننشرو التعليق هذا.',
  'Supprimer ce commentaire ?': 'تحب تفسّخ التعليق هذا؟',
  'Impossible de publier cette réponse.': 'ما نجمناش ننشرو الرد هذا.',
  'Répondre à {name}…': 'جاوب {name}…',
  'Voir {n} réponse': 'شوف رد واحد',
  'Voir les {n} réponses': { zero: 'ما فمّا حتى رد', one: 'شوف رد واحد', two: 'شوف زوز ردود', few: 'شوف {n} ردود', other: 'شوف {n} رد' },
  'Supprimer ce commentaire et ses réponses ?': 'تحب تفسّخ التعليق هذا والردود متاعو؟',

  // Hashtags
  'Hashtags populaires': 'الهاشتاغات الرائجة',
  '{n} publication': 'بوست واحد',
  '{n} publications': { zero: 'ما فمّا حتى بوست', one: 'بوست واحد', two: 'زوز بوستات', few: '{n} بوستات', other: '{n} بوست' },
  'Personne n’a encore publié avec ce hashtag.': 'حتى حد ما نشر بالهاشتاغ هذا للتوّ.',
  'Publications des artisans avec le hashtag #{tag}.': 'بوستات الصنايعية بالهاشتاغ #{tag}.',
  'Commentaire supprimé.': 'التعليق تفسّخ.',

  // Aperçu dans une conversation, page d'une publication, enregistrements
  'Voir la publication': 'شوف البوست',
  'Cette publication n’est plus disponible.': 'البوست هذا ما عادش موجود.',
  'Ce contenu n’est pas disponible': 'المحتوى هذا موش موجود',
  'Le lien est peut-être rompu, ou la publication a été supprimée.': 'يمكن الرابط مقصوص، ولا البوست تفسّخ.',
  'Retour au fil d’actualité': 'ارجع لآخر الأخبار',
  'Enregistrements': 'المحفوظات',
  'Aucun élément enregistré': 'ما سجّلت حتى شي',
  'Enregistrez les réalisations qui vous plaisent avec le menu « ··· » d’une publication pour les retrouver ici.':
    'سجّل الخدمات اللي تعجبك من المينيو « ··· » متاع البوست باش تلقاهم هوني.',
  'Parcourir le fil': 'شوف آخر الأخبار',

  // Comparateur avant / après
  'Avant': 'قبل',
  'Après': 'بعد',
  'Avant — {label}': 'قبل — {label}',
  'Après — {label}': 'بعد — {label}',
  'Comparer avant et après — {label}': 'قارن قبل وبعد — {label}'
} satisfies Dict;
