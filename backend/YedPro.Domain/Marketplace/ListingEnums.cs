namespace YedPro.Domain.Marketplace;

/// <summary>Numéros des rayons livrés avec l'application (<see cref="ListingCategory"/>) : le chantier et la maison.</summary>
public static class StandardCategories
{
    public const int Tools = 0;             // outils et machines
    public const int BuildingMaterials = 1; // ciment, brique, sable, fer
    public const int Tiles = 2;             // carrelage et faïence
    public const int Paint = 3;             // peinture et enduits
    public const int Plumbing = 4;          // plomberie et sanitaires
    public const int Electrical = 5;        // électricité et éclairage
    public const int Wood = 6;              // bois et panneaux
    public const int DoorsWindows = 7;      // portes et fenêtres
    public const int Ironwork = 8;          // fer forgé et métal
    public const int Furniture = 9;         // meubles et créations d'artisans
    public const int SiteEquipment = 10;    // échafaudages, bétonnières, protection
    public const int Other = 11;
}

public enum ListingCondition
{
    New = 0,
    LikeNew = 1,
    Good = 2,
    Used = 3
}

public enum ListingStatus
{
    Available = 0,
    Reserved = 1, // promise à un acheteur : encore visible
    Sold = 2      // retirée de la marketplace, gardée dans « Mes annonces »
}
