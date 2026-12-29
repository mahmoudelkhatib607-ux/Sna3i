namespace YedPro.Domain.Users;

/// <summary>Numéro de téléphone tunisien, au format +216XXXXXXXX (mobiles 2/4/5/9 et fixes 3/7).</summary>
public sealed record TunisianPhone
{
    private TunisianPhone(string value) => Value = value;

    public string Value { get; }

    /// <summary>
    /// Accepte « 22 123 456 », « +216 22123456 » ou « 0021622123456 » ; null si le numéro est invalide.
    /// </summary>
    public static TunisianPhone? Parse(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return null;
        var digits = string.Concat(input.Where(char.IsDigit));
        if (digits.StartsWith("00216")) digits = digits[5..];
        else if (digits.StartsWith("216") && digits.Length == 11) digits = digits[3..];
        return digits.Length == 8 && "234579".Contains(digits[0]) ? new TunisianPhone("+216" + digits) : null;
    }

    public override string ToString() => Value;
}
