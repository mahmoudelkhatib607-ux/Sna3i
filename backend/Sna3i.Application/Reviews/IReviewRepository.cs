namespace Sna3i.Application.Reviews;

public interface IReviewRepository
{
    /// <summary>Le client a-t-il déjà laissé un avis à cet artisan ? (un avis par paire)</summary>
    Task<bool> ExistsAsync(Guid artisanId, Guid clientId, CancellationToken ct = default);
}
