-- Modern share of Hard history mentions, recalculated from every question record (SQLite, nenquiz_questions.db)
with ev(id, year) as (values ('giza',-2560),('olymp0',-776),('rome',-753),('marathon',-490),('parthenon',-447),('alexander',-323),('qin',-221),('caesar',-44),('pompeii',79),('hadrian',122),('milan',313),('romefall',476),('hijra',622),('iberia',711),('tours',732),('charlemagne',800),('hastings',1066),('crusade1',1096),('magna',1215),('genghis',1227),('hundred',1337),('plague',1347),('constantinople',1453),('columbus',1492),('tordesillas',1494),('gama',1498),('luther',1517),('tenochtitlan',1521),('elcano',1522),('lepanto',1571),('armada',1588),('shakespeare',1616),('mayflower',1620),('taj',1632),('westphalia',1648),('londonfire',1666),('principia',1687),('lisbon',1755),('usindep',1776),('bastille',1789),('haiti',1791),('napoleon',1804),('dolores',1810),('waterloo',1815),('brazil',1822),('railway',1825),('opium',1839),('1848',1848),('darwin',1859),('civilwar',1861),('meiji',1868),('suez',1869),('germany',1871),('telephone',1876),('eiffel',1889),('olymp1',1896),('wright',1903),('titanic',1912),('ww1',1914),('october',1917),('versailles',1919),('lindbergh',1927),('crash',1929),('spaincw',1936),('ww2',1939),('pearl',1941),('dday',1944),('hiroshima',1945),('indiaind',1947),('prc',1949),('korea',1950),('sputnik',1957),('wallup',1961),('cuba',1962),('jfk',1963),('moon',1969),('saigon',1975),('chernobyl',1986),('walldown',1989),('mandela',1990),('ussr',1991),('euro',2002)),
q as (select id as qid, type, case when type='chronology' then substr(key, instr(substr(key, 8), ':') + 8) else substr(key, 6) end as ids,
             case when type='chronology' then substr(key, 8, instr(substr(key, 8), ':') - 1) end as dir
      from questions where category='history' and difficulty=3 and type in ('chronology','century')),
m as (select q.qid, q.type, q.dir, ev.year, row_number() over (partition by q.qid order by ev.year) as rn
      from q, json_each('["' || replace(q.ids, ',', '","') || '"]') j join ev on ev.id = j.value),
per as (select qid, type, count(*) as events, sum(year >= 1800) as modern,
        case when type='century' then null when max(dir)='last' then max(case when rn=4 then year end) - max(case when rn=3 then year end)
             else max(case when rn=2 then year end) - max(case when rn=1 then year end) end as gap
        from m group by qid, type)
select case when gap is null then 'century' when gap >= 200 then 'gap 200+' when gap >= 50 then 'gap 50-199' else 'gap 5-49' end as part,
       count(*) as questions, sum(modern > 0) as with_modern, sum(modern) as numerator, sum(events) as denominator,
       round(100.0 * sum(modern) / sum(events), 1) as rate_pct,
       round(100.0 * sum(modern) / (select sum(events) from per), 2) as points_of_headline
from per group by 1
union all
select 'ALL', count(*), sum(modern > 0), sum(modern), sum(events), round(100.0 * sum(modern) / sum(events), 1), round(100.0 * sum(modern) / sum(events), 2) from per;
