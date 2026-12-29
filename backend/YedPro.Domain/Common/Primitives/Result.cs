namespace YedPro.Domain.Common;

/// <summary>
/// Issue d'une opération métier : succès, ou échec porteur d'une <see cref="Error"/>.
/// Les règles métier ne lèvent pas d'exception : elles renvoient un résultat.
/// </summary>
public class Result
{
    private readonly Error? _error;

    protected Result(Error? error) => _error = error;

    public bool IsSuccess => _error is null;
    public bool IsFailure => !IsSuccess;

    /// <summary>Erreur de l'échec (exception si le résultat est un succès).</summary>
    public Error Error => _error ?? throw new InvalidOperationException("Un succès n'a pas d'erreur.");

    public static Result Success() => new(null);
    public static Result Failure(Error error) => new(error);
    public static Result<T> Success<T>(T value) => Result<T>.Success(value);

    public static implicit operator Result(Error error) => Failure(error);
}

/// <summary>Résultat porteur d'une valeur en cas de succès.</summary>
public sealed class Result<T> : Result
{
    private readonly T? _value;

    private Result(T value) : base(null) => _value = value;
    private Result(Error error) : base(error) { }

    /// <summary>Valeur du succès (exception si le résultat est un échec).</summary>
    public T Value => IsSuccess ? _value! : throw new InvalidOperationException("Un échec n'a pas de valeur.");

    public static Result<T> Success(T value) => new(value);
    public static new Result<T> Failure(Error error) => new(error);

    public static implicit operator Result<T>(T value) => new(value);
    public static implicit operator Result<T>(Error error) => new(error);
}
