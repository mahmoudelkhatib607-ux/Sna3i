import type { Dict } from '../../core/i18n/i18n';

// Pages publiques, partage de liens, devis modifiés ou annulés.
export default {
  // Titres de page et pages « métier + lieu »
  'Rechercher un artisan': 'لوّج على صنايعي',
  'YedPro : trouvez un artisan près de chez vous en Tunisie.': 'YedPro: القى صنايعي قريب ليك في تونس.',
  '{trade} à {place}': '{trade} في {place}',
  '{trade} en Tunisie': '{trade} في تونس',
  'Comparez les avis et les réalisations, puis demandez un devis.': 'قارن التقييمات والخدم، ومن بعد اطلب دوفي.',
  'Affiner la recherche': 'دقّق البحث',
  'Pas encore d’avis': 'ما فمّاش تقييمات توّا',
  'Aucun artisan ici pour le moment': 'ما فمّا حتى صنايعي هوني توّا',
  'Choisissez un autre gouvernorat ci-dessous.': 'اختار ولاية أخرى من لوطا.',
  'Autres gouvernorats': 'ولايات أخرين',
  'Autres métiers': 'صنايع أخرين',
  'Cette page n’existe pas': 'الصفحة هاذي ما فمّاش',
  'Page introuvable': 'الصفحة ما تلقاتش',
  // Partage d'un lien
  'Partager avec une autre application': 'ابعثها بتطبيق آخر',
  'WhatsApp, SMS, e-mail…': 'واتساب، SMS، إيميل…',
  'Envoyer par WhatsApp': 'ابعث في الواتساب',
  'Une réalisation de {name} sur YedPro': 'خدمة متاع {name} على YedPro',
  '{name} ({job}) sur YedPro': '{name} ({job}) على YedPro',
  // Devis modifié ou annulé
  'Modifier le devis {ref}': 'بدّل الدوفي {ref}',
  'Le client recevra la nouvelle version. L’ancienne restera consultable.': 'الحريف توصلو النسخة الجديدة، والقديمة تقعد تنجم تتشاف.',
  'Envoyer la nouvelle version': 'ابعث النسخة الجديدة',
  'Version {n}, modifiée le {date}': 'النسخة {n}، تبدّلت في {date}',
  'Version {n} du {date}': 'النسخة {n} متاع {date}',
  'Garder le devis': 'خلّي الدوفي',
  'Annuler le devis': 'الغي الدوفي',
  'Devis annulé. Le client est prévenu.': 'الدوفي تلغى. الحريف وصلو خبر.',
  'Masquer les versions précédentes': 'خبّي النسخ القديمة',
  'Voir les versions précédentes': 'شوف النسخ القديمة',
  // Messages de l'API
  'L\'artisan a annulé ce devis.': 'الصنايعي لغى الدوفي هذا.',
  'Ce devis ne peut plus être modifié.': 'الدوفي هذا ما عادش ينجم يتبدّل.',
  'Ce devis vient d\'être modifié. Relisez la nouvelle version avant de répondre.': 'الدوفي توّا تبدّل. اقرا النسخة الجديدة قبل ما تجاوب.',
  'Cet élément vient d\'être modifié. Rechargez la page et réessayez.': 'هذا توّا تبدّل. عاود حلّ الصفحة وجرّب مرة أخرى.',
} satisfies Dict;
