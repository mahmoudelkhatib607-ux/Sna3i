namespace YedPro.Domain.Appointments;

public enum AppointmentStatus
{
    Requested = 0, // demandé par le client, en attente de l'artisan
    Confirmed = 1,
    Declined = 2,  // refusé par l'artisan
    Cancelled = 3  // annulé par l'un ou l'autre
}
