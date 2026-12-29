import type { Dict } from '../../core/i18n/i18n';

// Clé = texte français exact utilisé dans le code ; valeur = traduction.
// Fil d'actualité, publications, commentaires, stories, enregistrements, réactions, avant / après.
export default {
  // Colonne de gauche du fil
  'Trouver un artisan': 'البحث عن حرفي',
  'Demandes de travaux': 'طلبات الأشغال',
  'Agenda': 'جدول المواعيد',
  'Tableau de bord': 'لوحة التحكم',
  'Profil professionnel': 'الملف المهني',
  'Vérification': 'التوثيق',
  'Administration': 'الإدارة',
  'Créer un compte': 'إنشاء حساب',
  'Vos raccourcis métiers': 'اختصارات المهن',
  'Tous les métiers': 'كل المهن',
  'Voir moins': 'عرض أقل',
  'Ville': 'المدينة',
  'YedPro · Artisans de Tunisie © 2026': 'YedPro · حرفيو تونس © 2026',

  // Fil
  'Filtré par': 'التصفية حسب',
  'Tout effacer': 'مسح الكل',
  'Quoi de neuf, {name} ?': 'ما الجديد يا {name}؟',
  'Quoi de neuf ?': 'ما الجديد؟',
  'Photo/vidéo': 'صورة/فيديو',
  'Photo ou vidéo': 'صورة أو فيديو',
  'Réalisation': 'إنجاز',
  'Texte coloré': 'نص ملوّن',
  'De quels travaux avez-vous besoin, {name} ?': 'ما الأشغال التي تحتاجها يا {name}؟',
  'De quels travaux avez-vous besoin ?': 'ما الأشغال التي تحتاجها؟',
  'Demande de travaux': 'طلب أشغال',
  'Publier une demande de travaux': 'نشر طلب أشغال',
  'Bienvenue sur YedPro': 'مرحبًا بك في YedPro',
  'Connectez-vous pour suivre des artisans, commenter leurs réalisations et demander des devis.':
    'سجّل الدخول لمتابعة الحرفيين والتعليق على أعمالهم وطلب عروض الأسعار.',
  'Créer une story': 'إنشاء قصة',
  'Les stories des artisans apparaîtront ici': 'ستظهر قصص الحرفيين هنا',
  'Artisans que vous pourriez suivre': 'حرفيون قد ترغب في متابعتهم',
  'Retirer': 'إزالة',
  '{n} publications masquées.': {
    one: 'تم إخفاء منشور واحد.', two: 'تم إخفاء منشورين.', few: 'تم إخفاء {n} منشورات.',
    many: 'تم إخفاء {n} منشورًا.', other: 'تم إخفاء {n} منشور.'
  },
  'Aucune publication': 'لا توجد منشورات',
  'Aucune réalisation ne correspond à ces filtres pour le moment.': 'لا توجد حاليًا أعمال تطابق عوامل التصفية هذه.',
  'Effacer les filtres': 'مسح عوامل التصفية',
  'Publication masquée. Vous verrez moins de publications de ce type.': 'تم إخفاء المنشور. سترى عددًا أقل من المنشورات المشابهة.',

  // Créer une publication
  'Créer une publication': 'إنشاء منشور',
  'Public · Réalisation': 'عام · إنجاز',
  'Quoi de neuf, {name} ? (@ une personne, # un sujet)': 'ما الجديد يا {name}؟ (@ شخص، # موضوع)',
  'Sans fond': 'بدون خلفية',
  'Fond {id}': 'خلفية {id}',
  'Déposez vos photos / vidéos ici': 'أفلت صورك / فيديوهاتك هنا',
  'Métier': 'المهنة',
  'Choisir…': 'اختر…',
  'Ajouter à votre publication': 'أضف إلى منشورك',
  'Photo / Vidéo': 'صورة / فيديو',
  'Publication…': 'جارٍ النشر…',

  // Publication (carte)
  'a partagé une publication.': 'شارك منشورًا.',
  "d MMMM 'à' HH:mm": 'd MMMM، HH:mm',
  'Plus d’options': 'المزيد من الخيارات',
  'Masquer la publication': 'إخفاء المنشور',
  'Retirer des enregistrements': 'إزالة من العناصر المحفوظة',
  'Enregistrer la publication': 'حفظ المنشور',
  'Retirer de vos éléments enregistrés.': 'إزالته من عناصرك المحفوظة.',
  'Ajouter à vos éléments enregistrés.': 'إضافته إلى عناصرك المحفوظة.',
  'Voir le profil de {name}': 'عرض ملف {name} الشخصي',
  'Voir moins de publications similaires.': 'عرض عدد أقل من المنشورات المشابهة.',
  'Signaler la publication': 'الإبلاغ عن المنشور',
  'Nous ne dirons pas à {name} qui l’a signalée.': 'لن نُعلم {name} بهوية من أبلغ عنه.',
  'Bloquer {name}': 'حظر {name}',
  'Vous ne pourrez plus vous voir ni vous contacter.': 'لن يتمكن أيٌّ منكما من رؤية الآخر أو التواصل معه.',
  'Supprimer la publication': 'حذف المنشور',
  '{n} commentaires': { one: 'تعليق واحد', two: 'تعليقان', few: '{n} تعليقات', many: '{n} تعليقًا', other: '{n} تعليق' },
  '{n} partages': { one: 'مشاركة واحدة', two: 'مشاركتان', few: '{n} مشاركات', many: '{n} مشاركة', other: '{n} مشاركة' },
  'Réactions': 'التفاعلات',
  'Commenter': 'تعليق',
  'Devis': 'عرض سعر',
  'Publication de {name}': 'منشور {name}',
  'Vous': 'أنت',
  'Vous et {n} autres personnes': {
    one: 'أنت وشخص آخر', two: 'أنت وشخصان آخران', few: 'أنت و{n} أشخاص آخرين',
    many: 'أنت و{n} شخصًا آخر', other: 'أنت و{n} شخص آخر'
  },
  '{n} réactions': { one: 'تفاعل واحد', two: 'تفاعلان', few: '{n} تفاعلات', many: '{n} تفاعلًا', other: '{n} تفاعل' },
  'Publication retirée de vos enregistrements.': 'تمت إزالة المنشور من عناصرك المحفوظة.',
  'Publication enregistrée.': 'تم حفظ المنشور.',
  'Voir': 'عرض',
  'Action impossible pour le moment.': 'يتعذّر تنفيذ هذا الإجراء حاليًا.',
  'Lien copié dans le presse-papiers.': 'تم نسخ الرابط إلى الحافظة.',
  'Impossible de masquer cette publication.': 'تعذّر إخفاء هذا المنشور.',
  'Supprimer définitivement cette publication ?': 'هل تريد حذف هذا المنشور نهائيًا؟',
  'Publication supprimée.': 'تم حذف المنشور.',
  'Suppression impossible.': 'تعذّر الحذف.',

  // Réactions
  'J’aime': 'أعجبني',
  'J’adore': 'أحببته',
  'Bravo': 'أحسنت',
  'Haha': 'هاها',
  'Wouah': 'واو',
  'Triste': 'أحزنني',

  // Commentaires
  'Chargement des commentaires…': 'جارٍ تحميل التعليقات…',
  'Aucun commentaire pour l’instant': 'لا توجد تعليقات بعد',
  'Soyez le premier à commenter.': 'كن أول من يعلّق.',
  'Signaler': 'إبلاغ',
  'Écrivez un commentaire… (@ pour mentionner)': 'اكتب تعليقًا… (@ للإشارة إلى شخص)',
  'Connectez-vous': 'سجّل الدخول',
  'pour commenter.': 'للتعليق.',
  'Impossible de publier ce commentaire.': 'تعذّر نشر هذا التعليق.',
  'Supprimer ce commentaire ?': 'هل تريد حذف هذا التعليق؟',
  'Impossible de publier cette réponse.': 'تعذّر نشر هذا الردّ.',
  'Répondre à {name}…': 'الردّ على {name}…',
  'Voir {n} réponse': 'عرض ردّ واحد',
  'Voir les {n} réponses': { zero: 'لا ردود', one: 'عرض ردّ واحد', two: 'عرض ردّين', few: 'عرض {n} ردود', many: 'عرض {n} ردًّا', other: 'عرض {n} ردّ' },
  'Supprimer ce commentaire et ses réponses ?': 'هل تريد حذف هذا التعليق وردوده؟',

  // Hashtags
  'Hashtags populaires': 'الوسوم الرائجة',
  '{n} publication': 'منشور واحد',
  '{n} publications': { zero: 'لا منشورات', one: 'منشور واحد', two: 'منشوران', few: '{n} منشورات', many: '{n} منشورًا', other: '{n} منشور' },
  'Personne n’a encore publié avec ce hashtag.': 'لم ينشر أحد بهذا الوسم بعد.',
  'Publications des artisans avec le hashtag #{tag}.': 'منشورات الحرفيين بالوسم #{tag}.',
  'Commentaire supprimé.': 'تم حذف التعليق.',

  // Aperçu dans une conversation, page d'une publication, enregistrements
  'Voir la publication': 'عرض المنشور',
  'Cette publication n’est plus disponible.': 'هذا المنشور لم يعد متاحًا.',
  'Ce contenu n’est pas disponible': 'هذا المحتوى غير متاح',
  'Le lien est peut-être rompu, ou la publication a été supprimée.': 'ربما يكون الرابط معطّلًا، أو ربما تم حذف المنشور.',
  'Retour au fil d’actualité': 'العودة إلى آخر الأخبار',
  'Enregistrements': 'العناصر المحفوظة',
  'Aucun élément enregistré': 'لا توجد عناصر محفوظة',
  'Enregistrez les réalisations qui vous plaisent avec le menu « ··· » d’une publication pour les retrouver ici.':
    'احفظ الأعمال التي تعجبك من قائمة « ··· » في المنشور لتجدها هنا.',
  'Parcourir le fil': 'تصفّح آخر الأخبار',

  // Comparateur avant / après
  'Avant': 'قبل',
  'Après': 'بعد',
  'Avant — {label}': 'قبل — {label}',
  'Après — {label}': 'بعد — {label}',
  'Comparer avant et après — {label}': 'المقارنة بين قبل وبعد — {label}'
} satisfies Dict;
