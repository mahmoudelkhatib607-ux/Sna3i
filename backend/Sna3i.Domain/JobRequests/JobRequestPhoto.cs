namespace Sna3i.Domain.JobRequests;

public class JobRequestPhoto
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid JobRequestId { get; set; }
    public JobRequest JobRequest { get; set; } = null!;
    public string Url { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}
