namespace YedPro.Domain.Marketplace;

/// <summary>Rayons de la marketplace : le chantier et la maison.</summary>
public enum ListingCategory
{
    Tools = 0,             // outils et machines
    BuildingMaterials = 1, // ciment, brique, sable, fer
    Tiles = 2,             // carrelage et faïence
    Paint = 3,             // peinture et enduits
    Plumbing = 4,          // plomberie et sanitaires
    Electrical = 5,        // électricité et éclairage
    Wood = 6,              // bois et panneaux
    DoorsWindows = 7,      // portes et fenêtres
    Ironwork = 8,          // fer forgé et métal
    Furniture = 9,         // meubles et créations d'artisans
    SiteEquipment = 10,    // échafaudages, bétonnières, protection
    Other = 11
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
