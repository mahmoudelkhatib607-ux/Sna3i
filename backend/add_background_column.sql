-- Ajoute la colonne "Background" (fond coloré des posts façon Facebook) à la table Posts.
-- Idempotent : ne fait rien si la colonne existe déjà.
USE [YedPro];
GO

IF COL_LENGTH('dbo.Posts', 'Background') IS NULL
BEGIN
    ALTER TABLE [dbo].[Posts] ADD [Background] NVARCHAR(MAX) NULL;
    PRINT 'Colonne Background ajoutee.';
END
ELSE
    PRINT 'Colonne Background deja presente - aucune action.';
GO
