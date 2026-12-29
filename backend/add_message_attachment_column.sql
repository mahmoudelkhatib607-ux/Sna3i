-- Ajoute la colonne "AttachmentUrl" (image jointe aux messages) à la table Messages.
-- Idempotent : ne fait rien si la colonne existe déjà.
USE [YedPro];
GO

IF COL_LENGTH('dbo.Messages', 'AttachmentUrl') IS NULL
BEGIN
    ALTER TABLE [dbo].[Messages] ADD [AttachmentUrl] NVARCHAR(MAX) NULL;
    PRINT 'Colonne AttachmentUrl ajoutee.';
END
ELSE
    PRINT 'Colonne AttachmentUrl deja presente - aucune action.';
GO
