import type { Dict } from '../../core/i18n/i18n';

// Pages publiques, partage de liens, devis modifiés ou annulés.
export default {
  // Titres de page et pages « métier + lieu »
  'Rechercher un artisan': 'البحث عن حرفي',
  'YedPro : trouvez un artisan près de chez vous en Tunisie.': 'YedPro: اعثر على حرفي قريب منك في تونس.',
  '{trade} à {place}': '{trade} في {place}',
  '{trade} en Tunisie': '{trade} في تونس',
  'Comparez les avis et les réalisations, puis demandez un devis.': 'قارن التقييمات والأعمال، ثم اطلب عرض سعر.',
  'Affiner la recherche': 'تدقيق البحث',
  'Pas encore d’avis': 'لا توجد تقييمات بعد',
  'Aucun artisan ici pour le moment': 'لا يوجد حرفيون هنا حاليًا',
  'Choisissez un autre gouvernorat ci-dessous.': 'اختر ولاية أخرى في الأسفل.',
  'Autres gouvernorats': 'ولايات أخرى',
  'Autres métiers': 'مهن أخرى',
  'Cette page n’existe pas': 'هذه الصفحة غير موجودة',
  'Page introuvable': 'الصفحة غير موجودة',
  // Partage d'un lien
  'Partager avec une autre application': 'المشاركة عبر تطبيق آخر',
  'WhatsApp, SMS, e-mail…': 'واتساب، رسالة قصيرة، بريد إلكتروني…',
  'Envoyer par WhatsApp': 'إرسال عبر واتساب',
  'Une réalisation de {name} sur YedPro': 'عمل من إنجاز {name} على YedPro',
  '{name} ({job}) sur YedPro': '{name} ({job}) على YedPro',
  // Devis modifié ou annulé
  'Modifier le devis {ref}': 'تعديل عرض السعر {ref}',
  'Le client recevra la nouvelle version. L’ancienne restera consultable.': 'سيتلقى العميل النسخة الجديدة، وتبقى القديمة متاحة للاطلاع.',
  'Envoyer la nouvelle version': 'إرسال النسخة الجديدة',
  'Version {n}, modifiée le {date}': 'النسخة {n}، عُدّلت في {date}',
  'Version {n} du {date}': 'النسخة {n} بتاريخ {date}',
  'Garder le devis': 'الاحتفاظ بعرض السعر',
  'Annuler le devis': 'إلغاء عرض السعر',
  'Devis annulé. Le client est prévenu.': 'تم إلغاء عرض السعر. تم إعلام العميل.',
  'Masquer les versions précédentes': 'إخفاء النسخ السابقة',
  'Voir les versions précédentes': 'عرض النسخ السابقة',
  // Messages de l'API
  'L\'artisan a annulé ce devis.': 'ألغى الحرفي عرض السعر هذا.',
  'Ce devis ne peut plus être modifié.': 'لم يعد بالإمكان تعديل عرض السعر هذا.',
  'Ce devis vient d\'être modifié. Relisez la nouvelle version avant de répondre.': 'تم تعديل عرض السعر للتو. اقرأ النسخة الجديدة قبل الرد.',
  'Cet élément vient d\'être modifié. Rechargez la page et réessayez.': 'تم تعديل هذا العنصر للتو. أعد تحميل الصفحة وحاول مجددًا.',
} satisfies Dict;
