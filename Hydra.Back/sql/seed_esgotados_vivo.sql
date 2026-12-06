-- ============================================================
-- Produtos ESGOTADOS para demonstração — loja 1 (VIVO)
--
-- Poucos itens com quantidade 0, para as telas mostrarem o status
-- "Esgotado" (Estoque), o cartão "Em falta" e o filtro "Abaixo do mínimo"
-- (Relatório), e o bloqueio de saída sem saldo.
--
--   - 5 produtos na filial 1
--   - 3 produtos na filial "VIVO - Paulista" (se ela não existir, esta
--     parte simplesmente não insere nada)
--
-- Sem estoque não há lote nem movimentação: o primeiro lote nasce na
-- primeira Entrada de Estoque de cada produto.
--
-- SKU: faixa da categoria, números x910+ (não colidem com os x901/x902 do
-- seed_demo_vivo.sql). Códigos de barras 7890000000301-... são fictícios.
-- ============================================================

START TRANSACTION;

SET @id_loja  = 1;
SET @filial_1 = 1;

-- ------------------------------------------------------------
-- Filial 1
-- ------------------------------------------------------------
INSERT INTO produtos
    (id_loja, id_filial, nome, descricao, categoria, preco_custo, preco_venda,
     codigo_barras, quantidade, estoque_minimo, unidade, lote, validade, status, sku, sku_numero)
VALUES
    (@id_loja, @filial_1, 'Café Torrado e Moído 500g', 'Embalagem a vácuo',  'Mercearia',        14.90, 21.90, '7890000000301', 0.000, 12.000, 'un', NULL, NULL, 'ativo', 'ME.0910', 910),
    (@id_loja, @filial_1, 'Leite Integral 1L',         'Caixa longa vida',   'Bebidas',           3.90,  5.79, '7890000000302', 0.000, 24.000, 'un', NULL, NULL, 'ativo', 'BE.4910', 4910),
    (@id_loja, @filial_1, 'Limão Tahiti',              'Vendido a granel',   'Hortifruti',        2.80,  5.99, NULL,            0.000,  5.000, 'kg', NULL, NULL, 'ativo', 'HO.2910', 2910),
    (@id_loja, @filial_1, 'Papel Higiênico 12 rolos',  'Folha dupla',        'Higiene e beleza', 13.50, 19.90, '7890000000304', 0.000,  8.000, 'un', NULL, NULL, 'ativo', 'HI.5910', 5910),
    (@id_loja, @filial_1, 'Sabão em Pó 1kg',           NULL,                 'Limpeza',           9.20, 14.49, '7890000000305', 0.000, 10.000, 'un', NULL, NULL, 'ativo', 'LI.6910', 6910);

-- ------------------------------------------------------------
-- Filial "VIVO - Paulista" (busca o id pelo nome)
-- ------------------------------------------------------------
INSERT INTO produtos
    (id_loja, id_filial, nome, descricao, categoria, preco_custo, preco_venda,
     codigo_barras, quantidade, estoque_minimo, unidade, lote, validade, status, sku, sku_numero)
SELECT @id_loja, f.id_filial, x.nome, x.descricao, x.categoria, x.preco_custo, x.preco_venda,
       x.codigo_barras, 0.000, x.estoque_minimo, x.unidade, NULL, NULL, 'ativo', x.sku, x.sku_numero
  FROM filiais f
  JOIN (
        SELECT 'Açúcar Refinado 1kg' AS nome, NULL AS descricao, 'Mercearia' AS categoria,
               3.60 AS preco_custo, 5.49 AS preco_venda, '7890000000311' AS codigo_barras,
               15.000 AS estoque_minimo, 'un' AS unidade, 'ME.0910' AS sku, 910 AS sku_numero
        UNION ALL
        SELECT 'Linguiça Toscana', 'Resfriada', 'Açougue',
               17.00, 26.90, NULL, 4.000, 'kg', 'AC.1910', 1910
        UNION ALL
        SELECT 'Pão de Forma 500g', 'Tradicional', 'Padaria',
               5.10, 8.99, '7890000000313', 6.000, 'un', 'PA.3910', 3910
  ) x
 WHERE f.id_loja = @id_loja
   AND f.nome = 'VIVO - Paulista';

COMMIT;

-- Conferência: deve listar os 8 produtos (ou 5, sem a filial Paulista).
SELECT f.nome AS filial, p.nome, p.categoria, p.quantidade, p.estoque_minimo, p.sku
  FROM produtos p
  JOIN filiais f ON f.id_filial = p.id_filial
 WHERE p.id_loja = @id_loja
   AND p.quantidade <= 0
 ORDER BY f.nome, p.nome;
