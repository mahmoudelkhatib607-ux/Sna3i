using YedPro.Application.Moderation.Commands;

namespace YedPro.Application.Support;

/// <summary>Demande d'aide. Sans compte (<paramref name="UserId"/> null), le nom et l'e-mail sont obligatoires.</summary>
public sealed record OpenSupportRequestCommand(Guid? UserId, SupportTopic Topic, string? Message, string? Name, string? Email) : ICommand<Guid>;

/// <summary>La personne complète sa demande.</summary>
public sealed record AddToSupportRequestCommand(Guid UserId, Guid RequestId, string? Message) : ICommand;

/// <summary>L'équipe répond dans l'application (personne avec un compte).</summary>
public sealed record AnswerSupportRequestCommand(Guid StaffId, Guid RequestId, string? Message) : ICommand;

/// <summary>L'équipe marque la demande comme traitée.</summary>
public sealed record CloseSupportRequestCommand(Guid RequestId) : ICommand;

/// <summary>Mes demandes, avec les réponses.</summary>
public sealed record GetMySupportRequestsQuery(Guid UserId) : IQuery<IReadOnlyList<SupportRequestDto>>;

public interface ISupportRepository
{
    /// <summary>La demande avec ses messages.</summary>
    Task<SupportRequest?> GetAsync(Guid id, CancellationToken ct = default);
    /// <summary>Demandes sans réponse de ce compte, ou de cet e-mail pour une personne sans compte.</summary>
    Task<int> CountWaitingAsync(Guid? userId, string? email, CancellationToken ct = default);
    void Add(SupportRequest request);
}

internal sealed class SupportHandler(ISupportRepository support, IAccountService accounts, TimeProvider clock)
    : ICommandHandler<OpenSupportRequestCommand, Guid>, ICommandHandler<AddToSupportRequestCommand>,
      ICommandHandler<AnswerSupportRequestCommand>, ICommandHandler<CloseSupportRequestCommand>
{
    private DateTime Now => clock.GetUtcNow().UtcDateTime;

    public async Task<Result<Guid>> Handle(OpenSupportRequestCommand cmd, CancellationToken ct)
    {
        var (name, email) = (cmd.Name, cmd.Email);
        if (cmd.UserId is { } userId && await accounts.FindByIdAsync(userId) is { } user) (name, email) = (user.FullName, user.Email);
        var request = SupportRequest.Open(cmd.UserId, name, email, cmd.Topic, cmd.Message,
            await support.CountWaitingAsync(cmd.UserId, email?.Trim(), ct), Now);
        if (request.IsFailure) return request.Error;
        support.Add(request.Value);
        return request.Value.Id;
    }

    public async Task<Result<Unit>> Handle(AddToSupportRequestCommand cmd, CancellationToken ct) =>
        await support.GetAsync(cmd.RequestId, ct) is { } request
            ? request.AddByUser(cmd.UserId, cmd.Message, Now).ToUnit()
            : SupportErrors.NotFound;

    public async Task<Result<Unit>> Handle(AnswerSupportRequestCommand cmd, CancellationToken ct) =>
        await support.GetAsync(cmd.RequestId, ct) is { } request
            ? request.ReplyByStaff(cmd.StaffId, cmd.Message, Now).ToUnit()
            : SupportErrors.NotFound;

    public async Task<Result<Unit>> Handle(CloseSupportRequestCommand cmd, CancellationToken ct)
    {
        if (await support.GetAsync(cmd.RequestId, ct) is not { } request) return SupportErrors.NotFound;
        request.Close(Now);
        return Unit.Value;
    }
}

/// <summary>L'équipe est prévenue d'une demande, la personne de la réponse.</summary>
internal sealed class SupportNotifications(INotificationService notifications, IStaffAccounts staff)
    : IPostCommitHandler<SupportRequested>, IPostCommitHandler<SupportAnswered>
{
    public async Task Handle(SupportRequested e, CancellationToken ct) =>
        await notifications.PushManyAsync((await staff.AllAsync(ct)).ToList(), NotificationType.Support,
            e.IsNew ? "Nouvelle demande d'aide" : "Réponse à une demande d'aide", e.Name, "/admin/aide");

    public Task Handle(SupportAnswered e, CancellationToken ct) =>
        notifications.PushAsync(e.UserId, NotificationType.Support, "YedPro vous a répondu",
            e.Message.Length > 160 ? e.Message[..160] + "…" : e.Message, "/aide");
}
