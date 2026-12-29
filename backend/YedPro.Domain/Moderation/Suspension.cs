namespace YedPro.Domain.Moderation;

/// <summary>Suspension d'un compte : qui l'a décidée, pourquoi, et quand elle a été levée. L'historique est gardé.</summary>
public class Suspension
{
    public const int MaxReasonLength = 300;

    public Guid Id { get; private set; } = Guid.NewGuid();
    public Guid UserId { get; private set; }
    public ApplicationUser User { get; private set; } = null!;
    public Guid SuspendedById { get; private set; }
    public ApplicationUser SuspendedBy { get; private set; } = null!;
    public string Reason { get; private set; } = string.Empty;
    public DateTime SuspendedAt { get; private set; }
    public Guid? LiftedById { get; private set; }
    public DateTime? LiftedAt { get; private set; }

    public bool IsActive => LiftedAt is null;

    private Suspension() { }

    /// <summary>Un administrateur ne suspend ni lui-même ni un autre administrateur, et donne toujours un motif.</summary>
    public static Result<Suspension> Decide(Guid userId, bool isAdministrator, Guid adminId, string? reason, DateTime nowUtc)
    {
        if (userId == adminId) return ReportErrors.CannotSuspendSelf;
        if (isAdministrator) return ReportErrors.CannotSuspendAdmin;
        var text = reason?.Trim() ?? "";
        if (text.Length == 0) return ReportErrors.SuspensionReasonRequired;
        return new Suspension
        {
            UserId = userId,
            SuspendedById = adminId,
            Reason = text.Length > MaxReasonLength ? text[..MaxReasonLength] : text,
            SuspendedAt = nowUtc
        };
    }

    public void Lift(Guid adminId, DateTime nowUtc)
    {
        if (!IsActive) throw new DomainException("Cette suspension est déjà levée.");
        LiftedById = adminId;
        LiftedAt = nowUtc;
    }
}
