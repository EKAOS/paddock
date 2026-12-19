-- Carte spéciale : la Peugeot 208 de Valentin (id 6670), légendaire, dans les paquets
insert into public.cards(id, rarity, brand, hp, vmax, y1, body, rk, name)
values (6670, 'L', 'Peugeot', 170, 215, 2017, 'c', 9999, 'Peugeot 208 de Valentin')
on conflict (id) do update set rarity = excluded.rarity, name = excluded.name, hp = excluded.hp, vmax = excluded.vmax;
insert into public.cards_cc(card_id, cc) values (6670, 'fr') on conflict (card_id) do nothing;
