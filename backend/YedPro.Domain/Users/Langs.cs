namespace YedPro.Domain.Users;

/// <summary>Langues de l'interface : français, arabe, derja tunisienne.</summary>
public static class Langs
{
    public const string Fr = "fr", Ar = "ar", Aeb = "aeb";
    public static readonly string[] All = { Fr, Ar, Aeb };
    public static string Normalize(string? lang) => lang is Ar or Aeb ? lang : Fr;
    public static bool IsRtl(string lang) => lang is Ar or Aeb;
}
