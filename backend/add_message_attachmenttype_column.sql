-- Ajoute la colonne "AttachmentType" (image / video / audio) à la table Messages.
-- Idempotent : ne fait rien si la colonne existe déjà.
USE [YedPro];
GO

IF COL_LENGTH('dbo.Messages', 'AttachmentType') IS NULL
BEGIN
    ALTER TABLE [dbo].[Messages] ADD [AttachmentType] NVARCHAR(16) NULL;
    PRINT 'Colonne AttachmentType ajoutee.';
END
ELSE
    PRINT 'Colonne AttachmentType deja presente - aucune action.';
GO
