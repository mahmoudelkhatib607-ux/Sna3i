using YedPro.Domain.Appointments;

namespace YedPro.Domain.Tests.Appointments;

public class WeeklyScheduleTests
{
    private static readonly DateTime Now = AppointmentBuilder.Now;
    private static readonly DateOnly Monday = new(2026, 12, 28);

    private static WeeklySchedule Schedule(params WeeklyTimeRange[] ranges) => WeeklySchedule.Create(ranges).Value;

    [Fact]
    public void Sans_horaires_definis_les_horaires_par_defaut_s_appliquent()
    {
        var schedule = WeeklySchedule.FromStored([]);

        Assert.True(schedule.IsDefault);
        Assert.Equal(12, schedule.Ranges.Count);
        Assert.DoesNotContain(schedule.Ranges, r => r.DayOfWeek == 0); // pas le dimanche
        Assert.Equal(new WeeklyTimeRange(1, 480, 720), schedule.Ranges[0]);
        Assert.Equal(new WeeklyTimeRange(1, 840, 1080), schedule.Ranges[1]);
    }

    [Fact]
    public void Aucune_plage_veut_dire_pas_de_rendez_vous_en_ligne()
    {
        var schedule = Schedule();
        var stored = Assert.Single(schedule.ToSlots(Guid.NewGuid()));
        Assert.Equal((0, 0, 0), (stored.DayOfWeek, stored.StartMinute, stored.EndMinute));

        var reloaded = WeeklySchedule.FromStored([new WeeklyTimeRange(0, 0, 0)]);
        Assert.False(reloaded.IsDefault);
        Assert.Empty(reloaded.Ranges);
        Assert.All(reloaded.FreeSlots(Monday, 7, [], Now), d => Assert.Empty(d.Starts));
    }

    [Fact]
    public void Les_plages_sont_enregistrees_pour_l_artisan()
    {
        var artisanId = Guid.NewGuid();
        var slots = Schedule(new WeeklyTimeRange(2, 480, 720), new WeeklyTimeRange(1, 600, 900)).ToSlots(artisanId);

        Assert.Equal(2, slots.Count);
        Assert.All(slots, s => Assert.Equal(artisanId, s.ArtisanId));
        Assert.Equal((2, 480, 720), (slots[0].DayOfWeek, slots[0].StartMinute, slots[0].EndMinute));
    }

    [Fact]
    public void Trop_de_plages_sont_refusees()
    {
        var ranges = Enumerable.Range(0, WeeklySchedule.MaxRanges + 1)
            .Select(i => new WeeklyTimeRange(i % 7, 60 * (i / 7), 60 * (i / 7) + 60)).ToList();
        Assert.Equal(AppointmentErrors.TooManyRanges, WeeklySchedule.Create(ranges).Error);
    }

    [Theory]
    [InlineData(1, 600, 630)]    // moins d'une heure
    [InlineData(7, 480, 720)]    // jour inconnu
    [InlineData(-1, 480, 720)]
    [InlineData(1, -60, 60)]     // avant minuit
    [InlineData(1, 1380, 1500)]  // après minuit
    public void Une_plage_invalide_est_refusee(int day, int start, int end) =>
        Assert.Equal(AppointmentErrors.InvalidRange, WeeklySchedule.Create([new WeeklyTimeRange(day, start, end)]).Error);

    [Fact]
    public void Deux_plages_qui_se_chevauchent_le_meme_jour_sont_refusees()
    {
        var overlapping = WeeklySchedule.Create([new WeeklyTimeRange(1, 480, 720), new WeeklyTimeRange(1, 600, 900)]);
        Assert.Equal(AppointmentErrors.OverlappingRanges, overlapping.Error);

        Assert.True(WeeklySchedule.Create([new WeeklyTimeRange(1, 480, 720), new WeeklyTimeRange(1, 720, 900)]).IsSuccess);
        Assert.True(WeeklySchedule.Create([new WeeklyTimeRange(1, 480, 720), new WeeklyTimeRange(2, 600, 900)]).IsSuccess);
    }

    [Fact]
    public void Les_creneaux_d_une_heure_suivent_les_plages_en_heure_de_Tunis()
    {
        var schedule = Schedule(new WeeklyTimeRange(2, 480, 630)); // mardi 8 h–10 h 30

        var days = schedule.FreeSlots(Monday, 2, [], Now);

        Assert.Equal(new[] { Monday, Monday.AddDays(1) }, days.Select(d => d.Day));
        Assert.Empty(days[0].Starts);
        // 8 h et 9 h à Tunis (le créneau de 10 h dépasserait la plage) = 7 h et 8 h UTC.
        Assert.Equal(new[] { new DateTime(2026, 12, 29, 7, 0, 0, DateTimeKind.Utc), new DateTime(2026, 12, 29, 8, 0, 0, DateTimeKind.Utc) },
            days[1].Starts);
    }

    [Fact]
    public void Un_creneau_doit_respecter_le_preavis_de_deux_heures()
    {
        var today = WeeklySchedule.Default.FreeSlots(Monday, 1, [], Now).Single(); // il est 9 h à Tunis

        Assert.Equal(TunisTime.ToUtc(Monday, 11 * 60), today.Starts[0]); // 8 h, 9 h et 10 h sont trop proches
        Assert.Equal(5, today.Starts.Count);                             // 11 h, puis 14 h → 17 h
    }

    [Fact]
    public void Un_creneau_deja_pris_n_est_plus_propose()
    {
        var tuesday = Monday.AddDays(1);
        var taken = new BookedPeriod(TunisTime.ToUtc(tuesday, 9 * 60 + 30), TunisTime.ToUtc(tuesday, 10 * 60 + 30));

        var day = WeeklySchedule.Default.FreeSlots(tuesday, 1, [taken], Now).Single();

        Assert.DoesNotContain(TunisTime.ToUtc(tuesday, 9 * 60), day.Starts);
        Assert.DoesNotContain(TunisTime.ToUtc(tuesday, 10 * 60), day.Starts);
        Assert.Contains(TunisTime.ToUtc(tuesday, 8 * 60), day.Starts);
        Assert.Contains(TunisTime.ToUtc(tuesday, 11 * 60), day.Starts);
    }

    [Fact]
    public void Pas_de_creneaux_au_dela_de_soixante_jours()
    {
        var days = WeeklySchedule.Default.FreeSlots(Monday.AddDays(55), 10, [], Now);

        Assert.Equal(6, days.Count); // jours 55 à 60 inclus
        Assert.Equal(Monday.AddDays(AgendaRules.MaxDaysAhead), days[^1].Day);
    }

    [Fact]
    public void Un_creneau_est_libre_s_il_figure_dans_les_creneaux_du_jour()
    {
        var start = AppointmentBuilder.TomorrowAtTen;

        Assert.True(WeeklySchedule.Default.IsFree(start, [], Now));
        Assert.False(WeeklySchedule.Default.IsFree(start.AddMinutes(30), [], Now)); // pas au début d'un créneau
        Assert.False(WeeklySchedule.Default.IsFree(start, [new BookedPeriod(start, start.AddHours(1))], Now));
        Assert.False(WeeklySchedule.Default.IsFree(new DateTime(2026, 12, 27, 9, 0, 0, DateTimeKind.Utc), [], Now)); // dimanche
    }

    [Fact]
    public void Le_nombre_de_jours_est_ramene_entre_un_et_soixante()
    {
        Assert.Equal(1, AgendaRules.ClampDays(0));
        Assert.Equal(14, AgendaRules.ClampDays(14));
        Assert.Equal(60, AgendaRules.ClampDays(365));
    }
}
