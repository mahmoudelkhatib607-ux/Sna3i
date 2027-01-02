namespace YedPro.Application.Verification.Commands;

/// <summary>Envoie par SMS un code à 6 chiffres (un envoi par minute).</summary>
public sealed record SendPhoneCodeCommand(Guid UserId, string? Phone) : ICommand;

/// <summary>Valide le code reçu : le numéro est enregistré comme vérifié.</summary>
public sealed record ConfirmPhoneCommand(Guid UserId, string? Phone, string Code) : ICommand;

internal sealed class SendPhoneCodeHandler(IAccountService accounts, IPhoneCodeThrottle throttle, ISmsSender sms,
    TimeProvider clock) : ICommandHandler<SendPhoneCodeCommand>
{
    public async Task<Result<Unit>> Handle(SendPhoneCodeCommand cmd, CancellationToken ct)
    {
        if (TunisianPhone.Parse(cmd.Phone) is not { } phone) return PhoneErrors.InvalidNumberWithExample;
        if (!sms.IsAvailable) return PhoneErrors.SmsUnavailable;
        if (throttle.RemainingDelay(cmd.UserId, clock.GetUtcNow().UtcDateTime) is { } wait) return PhoneErrors.ResendTooSoon(wait);
        if (await accounts.IsPhoneVerifiedByAnotherAsync(cmd.UserId, phone, ct)) return PhoneErrors.AlreadyVerifiedElsewhere;

        var user = await accounts.FindByIdAsync(cmd.UserId);
        if (user is null) return AccountErrors.NotFound;

        var code = await accounts.CreatePhoneCodeAsync(user, phone);
        throttle.RecordSent(cmd.UserId, clock.GetUtcNow().UtcDateTime);
        await sms.SendAsync(phone.Value, $"YedPro : votre code de vérification est {code}. Il expire dans quelques minutes. Ne le partagez avec personne.");
        return Unit.Value;
    }
}

internal sealed class ConfirmPhoneHandler(IAccountService accounts, IPhoneCodeThrottle throttle)
    : ICommandHandler<ConfirmPhoneCommand>
{
    public async Task<Result<Unit>> Handle(ConfirmPhoneCommand cmd, CancellationToken ct)
    {
        if (TunisianPhone.Parse(cmd.Phone) is not { } phone) return PhoneErrors.InvalidNumber;
        if (!throttle.TryUseAttempt(cmd.UserId)) return PhoneErrors.TooManyCodeAttempts;

        var user = await accounts.FindByIdAsync(cmd.UserId);
        if (user is null) return AccountErrors.NotFound;
        if (!await accounts.ConfirmPhoneAsync(user, phone, cmd.Code.Trim())) return PhoneErrors.InvalidCode;

        throttle.Clear(cmd.UserId);
        return Unit.Value;
    }
}
