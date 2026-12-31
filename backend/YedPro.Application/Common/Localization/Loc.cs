using System.Collections.Concurrent;
using System.Globalization;

namespace YedPro.Application.Common.Localization;

/// <summary>
/// Texte produit par le serveur, traduit au moment de l'envoi selon la langue du destinataire.
/// Le gabarit français sert de clé (comme côté Angular) ; les arguments {0}, {1}… peuvent eux-mêmes
/// être des textes à traduire (<see cref="LocText"/>) ou des dates (<see cref="LocDate"/>).
/// Une chaîne simple se convertit d'elle-même (texte sans traduction : affiché tel quel).
/// </summary>
public sealed record LocText(string Template, params object?[] Args)
{
    public static implicit operator LocText(string text) => new(text);
    public string Render(string lang) => Loc.Render(this, lang);
    public override string ToString() => Render(Langs.Fr);
}

/// <summary>Date affichée en heure de Tunis dans la langue du destinataire (« mar. 29 déc. à 10:00 »).</summary>
public sealed record LocDate(DateTime Utc, bool Relative = false);

public static class Loc
{
    public static LocText T(string template, params object?[] args) => new(template, args);
    public static LocDate Date(DateTime utc) => new(utc);
    public static LocDate RelativeDate(DateTime utc) => new(utc, true);

    public static string Render(LocText text, string lang)
    {
        lang = Langs.Normalize(lang);
        var template = lang == Langs.Fr ? text.Template
            : Names.TryGetValue(text.Template, out var name) ? name
            : Texts.TryGetValue(text.Template, out var tr) ? (lang == Langs.Ar ? tr.Ar : tr.Aeb)
            : Catalog.TunisianPlaces.ArabicName(text.Template) ?? text.Template;
        if (text.Args.Length == 0) return template;
        var args = text.Args.Select(a => a switch
        {
            LocText l => (object)l.Render(lang),
            LocDate d => d.Relative ? TunisTime.Relative(d.Utc, lang) : TunisTime.Format(d.Utc, lang),
            _ => a
        }).ToArray();
        return string.Format(CultureInfo.InvariantCulture, template, args);
    }

    /// <summary>Noms arabes donnés par l'administrateur (métiers ajoutés) ; lus au démarrage, puis à chaque changement.</summary>
    private static readonly ConcurrentDictionary<string, string> Names = new();

    public static void SetName(string french, string? arabic)
    {
        if (arabic is null) Names.TryRemove(french, out _);
        else Names[french] = arabic;
    }

    /// <summary>Gabarit français → (arabe, derja). Tournures neutres (sans verbe genré) quand c'est possible.</summary>
    private static readonly Dictionary<string, (string Ar, string Aeb)> Texts = new()
    {
        // Vérification des artisans
        ["Vérification refusée"] = ("تم رفض التوثيق", "التوثيق تْرفض"),
        ["Pièces illisibles ou incomplètes."] = ("الوثائق غير واضحة أو ناقصة.", "الوثائق موش واضحة ولا ناقصة."),
        ["{0} Vous pouvez déposer de nouvelles pièces."] = ("{0} يمكنك إرسال وثائق جديدة.", "{0} تنجم تبعث وثائق جديدة."),
        ["Profil vérifié ✅"] = ("تم توثيق ملفك ✅", "البروفيل متاعك تْوثّق ✅"),
        ["Votre profil est désormais vérifié."] = ("أصبح ملفك الشخصي موثّقًا.", "البروفيل متاعك ولّى موثّق."),

        // Rendez-vous
        ["Demande de rendez-vous"] = ("طلب موعد", "طلب موعد"),
        ["Rendez-vous confirmé ✅"] = ("تم تأكيد الموعد ✅", "الموعد تأكّد ✅"),
        ["Rendez-vous refusé"] = ("تم رفض الموعد", "الموعد تْرفض"),
        ["{0} n'est pas disponible {1}. Choisissez un autre créneau."] =
            ("لا يتوفّر موعد مع {0} {1}. اختر موعدًا آخر.", "ما فمّاش موعد مع {0} {1}. اختار وقت آخر."),
        ["Rendez-vous annulé"] = ("تم إلغاء الموعد", "الموعد تبطّل"),
        ["{0} a annulé le rendez-vous du {1}."] = ("أُلغي موعد {1} من طرف {0}.", "الموعد متاع {1} تبطّل من عند {0}."),
        ["Rendez-vous dans moins d'une heure"] = ("موعد بعد أقل من ساعة", "عندك موعد في أقل من ساعة"),
        ["Rappel de rendez-vous"] = ("تذكير بموعد", "تذكير بالموعد"),
        ["Avec {0}, {1}."] = ("مع {0}، {1}.", "مع {0}، {1}."),
        ["Avec {0}, {1} — {2}."] = ("مع {0}، {1} — {2}.", "مع {0}، {1} — {2}."),

        // Messages
        ["Nouveau message"] = ("رسالة جديدة", "ميساج جديد"),
        ["{0} vous a écrit."] = ("رسالة جديدة من {0}.", "ميساج جديد من عند {0}."),
        ["{0} vous a envoyé un message vocal."] = ("رسالة صوتية من {0}.", "ميساج صوتي من عند {0}."),
        ["{0} vous a envoyé une vidéo."] = ("فيديو من {0}.", "فيديو من عند {0}."),
        ["{0} a partagé sa position."] = ("موقع مشترك من {0}.", "موقع من عند {0}."),
        ["{0} vous a envoyé une publication."] = ("منشور من {0}.", "بوست من عند {0}."),
        ["{0} vous a envoyé une photo."] = ("صورة من {0}.", "تصويرة من عند {0}."),
        ["Message vocal"] = ("رسالة صوتية", "ميساج صوتي"),
        ["Photo"] = ("صورة", "تصويرة"),
        ["Vidéo"] = ("فيديو", "فيديو"),
        ["Position partagée"] = ("موقع مشترك", "موقع"),
        ["Publication"] = ("منشور", "بوست"),
        ["Devis"] = ("عرض سعر", "دوفي"),
        ["Demande de travaux"] = ("طلب أشغال", "طلب خدمة"),
        ["Annonce"] = ("إعلان", "إعلان"),

        // Appels
        ["Appel manqué"] = ("مكالمة فائتة", "مكالمة فاتتك"),
        ["{0} a essayé de vous joindre ({1})."] = ("مكالمة فائتة من {0} ({1}).", "فاتتك مكالمة من عند {0} ({1})."),
        ["appel vocal"] = ("مكالمة صوتية", "مكالمة صوتية"),
        ["appel vidéo"] = ("مكالمة فيديو", "مكالمة فيديو"),
        ["Appel vocal entrant…"] = ("مكالمة صوتية واردة…", "مكالمة صوتية جاية…"),
        ["Appel vidéo entrant…"] = ("مكالمة فيديو واردة…", "مكالمة فيديو جاية…"),
        ["Répondre"] = ("ردّ", "جاوب"),
        ["Refuser"] = ("رفض", "ارفض"),
        ["Appel pris sur un autre appareil"] = ("تمّ الردّ على المكالمة من جهاز آخر", "المكالمة تجاوبت من جهاز آخر"),
        ["Appel refusé"] = ("تمّ رفض المكالمة", "المكالمة ترفضت"),
        ["Quelqu'un"] = ("شخص ما", "واحد"),

        // Devis et travaux
        ["Nouveau devis"] = ("عرض سعر جديد", "دوفي جديد"),
        ["Devis modifié"] = ("تم تعديل عرض السعر", "الدوفي تْبدّل"),
        ["Devis annulé"] = ("تم إلغاء عرض السعر", "الدوفي تْلغى"),
        ["{0} — {1} DT"] = ("{0} — {1} د.ت", "{0} — {1} د.ت"),
        ["Devis accepté ✅"] = ("تم قبول عرض السعر ✅", "الدوفي تقبل ✅"),
        ["Devis refusé"] = ("تم رفض عرض السعر", "الدوفي تْرفض"),
        ["Travaux commencés 🔨"] = ("بدأت الأشغال 🔨", "الخدمة بدات 🔨"),
        ["{0} a démarré : {1}"] = ("انطلقت الأشغال مع {0}: {1}", "الخدمة بدات مع {0}: {1}"),
        ["Travaux terminés ✅"] = ("انتهت الأشغال ✅", "الخدمة كملت ✅"),
        ["{0} a terminé : {1}"] = ("انتهت الأشغال مع {0}: {1}", "الخدمة كملت مع {0}: {1}"),
        ["{0} a terminé « {1} ». Donnez votre avis !"] =
            ("انتهت أشغال « {1} » مع {0}. شاركنا تقييمك!", "خدمة « {1} » كملت مع {0}. عطينا رايك!"),

        // Demandes de travaux
        ["Demande urgente ⚡"] = ("طلب طارئ ⚡", "طلب مستعجل ⚡"),
        ["Nouvelle demande de travaux"] = ("طلب أشغال جديد", "طلب خدمة جديد"),
        ["{0} à {1} : {2}"] = ("{0} في {1}: {2}", "{0} في {1}: {2}"),
        ["{0} : {1}"] = ("{0}: {1}", "{0}: {1}"),
        ["Réponse à votre demande"] = ("ردّ على طلبك", "جاك رد على الطلب متاعك"),
        ["{0} ({1}) a répondu : {2}"] = ("ردّ من {0} ({1}): {2}", "جاك رد من عند {0} ({1}): {2}"),

        // Marketplace
        ["Message pour votre annonce"] = ("رسالة بخصوص إعلانك", "ميساج على الإعلان متاعك"),
        ["{0} vous écrit pour « {1} »."] = ("رسالة من {0} بخصوص «{1}».", "ميساج من عند {0} على «{1}»."),

        ["Annonce retirée"] = ("تم سحب إعلانك", "الإعلان متاعك تْنحّى"),
        ["« {0} » n'est plus en ligne. Motif : {1}"] = ("لم يعد إعلان «{0}» منشورًا. السبب: {1}", "الإعلان «{0}» ما عادش يظهر. السبب: {1}"),
        ["Annonce remise en ligne"] = ("تمت إعادة نشر إعلانك", "الإعلان متاعك رجع"),
        ["« {0} » est de nouveau visible."] = ("إعلان «{0}» ظاهر من جديد.", "الإعلان «{0}» رجع يظهر."),

        // Modération
        ["Vous avez accès à l'administration de YedPro"] = ("أصبح بإمكانك دخول إدارة YedPro", "ولّيت تنجم تدخل لإدارة YedPro"),
        ["Vous êtes administrateur."] = ("دورك: مدير.", "الدور متاعك: مدير."),
        ["Vous êtes modérateur."] = ("دورك: مشرف.", "الدور متاعك: مشرف."),
        ["Nouvelle demande d'aide"] = ("طلب مساعدة جديد", "طلب مساعدة جديد"),
        ["Réponse à une demande d'aide"] = ("ردّ على طلب مساعدة", "رد على طلب مساعدة"),
        ["YedPro vous a répondu"] = ("ردّ من فريق YedPro", "جاك رد من YedPro"),
        ["Avertissement de YedPro"] = ("تنبيه من YedPro", "تنبيه من YedPro"),

        // Réseau social
        ["Nouvel abonné"] = ("متابِع جديد", "متابع جديد"),
        ["{0} vous suit."] = ("متابِع جديد: {0}.", "عندك متابع جديد: {0}."),
        ["{0} a partagé votre publication"] = ("مشاركة جديدة لمنشورك من {0}", "البوست متاعك تشارك من عند {0}"),
        ["{0} a réagi à votre publication"] = ("تفاعل جديد من {0} على منشورك", "تفاعل جديد من عند {0} على البوست متاعك"),
        ["{0} a commenté votre publication"] = ("تعليق جديد من {0} على منشورك", "تعليق جديد من عند {0} على البوست متاعك"),
        ["{0} a répondu à votre commentaire"] = ("ردّ جديد من {0} على تعليقك", "جاك رد من عند {0} على التعليق متاعك"),
        ["{0} vous a mentionné {1}"] = ("إشارة إليك من {0} {1}", "تاغ جديد من عند {0} {1}"),
        ["dans une publication"] = ("في منشور", "في بوست"),
        ["dans un commentaire"] = ("في تعليق", "في تعليق"),
        ["J'aime"] = ("أعجبني", "عجبني"),
        ["J'adore"] = ("أحببته", "حبّيتو"),
        ["Bravo"] = ("برافو", "برافو"),
        ["Haha"] = ("هههه", "هههه"),
        ["Wouah"] = ("واو", "واو"),
        ["Triste"] = ("حزين", "حزين"),

        // Avis
        ["Nouvel avis"] = ("تقييم جديد", "تقييم جديد"),
        ["Note : {0}/5"] = ("التقييم: {0}/5", "التقييم: {0}/5"),

        // Métiers (les noms de lieux viennent de Catalog/TunisianPlaces)
        ["Peintre"] = ("دهّان", "دهّان"),
        ["Ferronnier"] = ("حدّاد", "حدّاد"),
        ["Staffeur/Plâtrier"] = ("جبّاس", "جبّاس"),
        ["Menuisier"] = ("نجّار", "نجّار"),
        ["Plombier"] = ("سبّاك", "بلومبي"),
        ["Carreleur"] = ("مبلّط", "مبلّط"),
        ["Électricien"] = ("كهربائي", "تريسيان"),
        ["Maçon"] = ("بنّاء", "بنّاي"),
    };
}
