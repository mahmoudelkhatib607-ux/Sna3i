using YedPro.Domain.Notifications;

namespace YedPro.Domain.Tests.Notifications;

public class NotificationTests
{
    private static readonly DateTime Now = new(2026, 12, 29, 10, 0, 0, DateTimeKind.Utc);

    [Fact]
    public void Une_notification_est_creee_non_lue()
    {
        var user = Guid.NewGuid();
        var n = Notification.Create(user, NotificationType.Quote, "Nouveau devis", "Portail — 1200 DT", "/messages/1", Now);

        Assert.NotEqual(Guid.Empty, n.Id);
        Assert.Equal(user, n.UserId);
        Assert.Equal(NotificationType.Quote, n.Type);
        Assert.Equal("Nouveau devis", n.Title);
        Assert.Equal("Portail — 1200 DT", n.Body);
        Assert.Equal("/messages/1", n.LinkUrl);
        Assert.False(n.IsRead);
        Assert.Equal(Now, n.CreatedAt);
        Assert.True(n.IsFor(user));
        Assert.False(n.IsFor(Guid.NewGuid()));
    }

    [Fact]
    public void La_lecture_est_definitive_et_repetable()
    {
        var n = Notification.Create(Guid.NewGuid(), NotificationType.Follow, "Nouvel abonné", null, null, Now);

        n.MarkRead();
        n.MarkRead();

        Assert.True(n.IsRead);
    }
}
