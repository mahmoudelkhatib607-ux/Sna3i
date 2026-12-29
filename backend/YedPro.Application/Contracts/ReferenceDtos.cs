namespace YedPro.Application.Contracts;

public record TradeDto(int Id, string Name, string Slug);
public record CityDto(int Id, string Name, string Governorate, double Latitude, double Longitude);
