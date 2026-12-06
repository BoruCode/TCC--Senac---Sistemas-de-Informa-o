-- ============================================================
-- Dados de demonstração — loja 1 (VIVO), usuária 1 (Madu, administradora)
--
-- 1) Produtos para a filial atual (id_filial = 1)
-- 2) Nova filial "VIVO - Paulista" para a mesma loja
-- 3) Produtos para a nova filial
--
-- A administradora acessa todas as filiais ativas da loja sem precisar
-- de linha em usuario_filiais (ver comentário no schema.sql).
--
-- SKU: prefixo da categoria + número dentro da faixa da categoria
-- (Mercearia 0001-1000, Açougue 1001-2000, Hortifruti 2001-3000,
-- Padaria 3001-4000, Bebidas 4001-5000, Higiene e beleza 5001-6000,
-- Limpeza 6001-7000, Pet 7001-8000, Tabacaria 8001-9000).
-- Os números usam o fim de cada faixa (x9xx) para não colidir com os
-- SKUs que a tela já gerou a partir do início da faixa.
-- ============================================================

START TRANSACTION;

SET @id_loja    = 1;
SET @id_usuario = 1;
SET @filial_1   = 1;

-- ------------------------------------------------------------
-- 1) Produtos da filial 1
-- ------------------------------------------------------------
INSERT INTO produtos
    (id_loja, id_filial, nome, descricao, categoria, preco_custo, preco_venda,
     codigo_barras, quantidade, estoque_minimo, unidade, lote, validade, status, sku, sku_numero)
VALUES
    (@id_loja, @filial_1, 'Arroz Branco Tipo 1 5kg',  'Pacote 5 kg',                 'Mercearia',        19.90, 27.90, '7890000000101',  40.000, 10.000, 'un', 'L2611A', '2027-08-30', 'ativo',   'ME.0901', 901),
    (@id_loja, @filial_1, 'Feijão Carioca 1kg',       'Pacote 1 kg',                 'Mercearia',         5.40,  8.49, '7890000000102',   6.000, 15.000, 'un', 'L2610B', '2027-03-15', 'ativo',   'ME.0902', 902),
    (@id_loja, @filial_1, 'Patinho Moído',            'Carne bovina moída',          'Açougue',          32.00, 44.90, NULL,               8.750,  5.000, 'kg', 'AC1203', '2026-12-10', 'ativo',   'AC.1901', 1901),
    (@id_loja, @filial_1, 'Banana Prata',             'Vendida a granel',            'Hortifruti',        3.20,  6.99, NULL,              22.400, 10.000, 'kg', NULL,     '2026-12-12', 'ativo',   'HO.2901', 2901),
    (@id_loja, @filial_1, 'Pão Francês',              'Produção própria',            'Padaria',           0.45,  0.90, NULL,             120.000, 50.000, 'un', NULL,     '2026-12-07', 'ativo',   'PA.3901', 3901),
    (@id_loja, @filial_1, 'Refrigerante Cola 2L',     'Garrafa PET',                 'Bebidas',           6.10,  9.99, '7890000000106',  60.000, 24.000, 'un', 'B5521',  '2027-05-20', 'ativo',   'BE.4901', 4901),
    (@id_loja, @filial_1, 'Água Mineral 500ml',       'Sem gás',                     'Bebidas',           0.80,  2.50, '7890000000107',   0.000, 24.000, 'un', 'B5530',  '2027-11-01', 'ativo',   'BE.4902', 4902),
    (@id_loja, @filial_1, 'Sabonete Neutro 90g',      NULL,                          'Higiene e beleza',  1.30,  2.99, '7890000000108',  35.000, 12.000, 'un', 'H0091',  '2028-01-31', 'ativo',   'HI.5901', 5901),
    (@id_loja, @filial_1, 'Detergente Líquido 500ml', 'Neutro',                      'Limpeza',           1.70,  3.29, '7890000000109',  48.000, 20.000, 'un', 'LP332',  '2027-09-10', 'ativo',   'LI.6901', 6901),
    (@id_loja, @filial_1, 'Ração Cães Adultos 1kg',   'Sabor carne',                 'Pet',              11.50, 18.90, '7890000000110',  12.000,  4.000, 'un', 'PT778',  '2026-11-30', 'inativo', 'PE.7901', 7901);

-- ------------------------------------------------------------
-- 2) Nova filial da loja 1
-- ------------------------------------------------------------
INSERT INTO filiais (id_loja, nome, cnpj, telefone, endereco, cidade, estado, cep, status)
VALUES (@id_loja, 'Denguinho', NULL, '11934567890',
        'Avenida Paulista, 1000, Bela Vista', 'São Paulo', 'SP', '01310100', 'ativa');

SET @filial_2 = LAST_INSERT_ID();

-- ------------------------------------------------------------
-- 3) Produtos da nova filial
-- ------------------------------------------------------------
INSERT INTO produtos
    (id_loja, id_filial, nome, descricao, categoria, preco_custo, preco_venda,
     codigo_barras, quantidade, estoque_minimo, unidade, lote, validade, status, sku, sku_numero)
VALUES
    (@id_loja, @filial_2, 'Macarrão Espaguete 500g',  'Sêmola',                      'Mercearia',         2.90,  4.99, '7890000000201',  55.000, 20.000, 'un', 'M4410',  '2027-10-05', 'ativo',   'ME.0901', 901),
    (@id_loja, @filial_2, 'Óleo de Soja 900ml',       NULL,                          'Mercearia',         5.80,  8.99, '7890000000202',   9.000, 12.000, 'un', 'O2290',  '2027-06-18', 'ativo',   'ME.0902', 902),
    (@id_loja, @filial_2, 'Peito de Frango',          'Sem osso, resfriado',         'Açougue',          14.00, 21.90, NULL,              15.300,  6.000, 'kg', 'FR0612', '2026-12-09', 'ativo',   'AC.1901', 1901),
    (@id_loja, @filial_2, 'Tomate Italiano',          'Vendido a granel',            'Hortifruti',        4.50,  8.99, NULL,               3.200,  8.000, 'kg', NULL,     '2026-12-11', 'ativo',   'HO.2901', 2901),
    (@id_loja, @filial_2, 'Alface Crespa',            'Unidade',                     'Hortifruti',        1.20,  3.49, NULL,              30.000, 10.000, 'un', NULL,     '2026-12-08', 'ativo',   'HO.2902', 2902),
    (@id_loja, @filial_2, 'Bolo de Cenoura',          'Fatia, cobertura chocolate', 'Padaria',           2.00,  6.50, NULL,              18.000,  6.000, 'un', NULL,     '2026-12-05', 'ativo',   'PA.3901', 3901),
    (@id_loja, @filial_2, 'Suco de Laranja 1L',       'Integral',                    'Bebidas',           5.20,  9.49, '7890000000207',  24.000, 12.000, 'un', 'S9001',  '2027-01-20', 'ativo',   'BE.4901', 4901),
    (@id_loja, @filial_2, 'Shampoo 350ml',            'Cabelos normais',             'Higiene e beleza',  8.90, 15.90, '7890000000208',  14.000,  6.000, 'un', 'SH120',  '2028-04-30', 'ativo',   'HI.5901', 5901),
    (@id_loja, @filial_2, 'Água Sanitária 2L',        NULL,                          'Limpeza',           3.40,  6.49, '7890000000209',   0.000, 10.000, 'un', 'AS455',  '2027-07-07', 'ativo',   'LI.6901', 6901),
    (@id_loja, @filial_2, 'Areia Higiênica 4kg',      'Para gatos',                  'Pet',               9.00, 16.90, '7890000000210',  10.000,  3.000, 'un', 'AR300',  NULL,         'ativo',   'PE.7901', 7901);

-- ------------------------------------------------------------
-- Movimentação de entrada (origem 'cadastro') para cada produto com
-- estoque, como a tela de cadastro faz — mantém o histórico coerente.
-- ------------------------------------------------------------
INSERT INTO movimentacoes_estoque (id_loja, id_filial, id_produto, id_usuario, tipo, quantidade, origem)
SELECT p.id_loja, p.id_filial, p.id_produto, @id_usuario, 'entrada', p.quantidade, 'cadastro'
  FROM produtos p
 WHERE p.id_loja = @id_loja
   AND p.id_filial IN (@filial_1, @filial_2)
   AND p.sku_numero IN (901, 902, 1901, 2901, 2902, 3901, 4901, 4902, 5901, 6901, 7901)
   AND p.quantidade > 0
   AND NOT EXISTS (SELECT 1 FROM movimentacoes_estoque m WHERE m.id_produto = p.id_produto);

COMMIT;
