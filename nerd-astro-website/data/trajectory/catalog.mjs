// The history of flights to the Moon, the planets and beyond: every mission of the solar system page, with or without a known path.
// Columns: id | name | GCAT launch tag | destination | who | result | dates
//   destination  moon mercury venus mars outer small sun space (space = observatories near the points L1 and L2)
//   result       fail = the rocket failed, stuck = never left Earth orbit, lost = contact lost on the way or before the goal, miss = missed the goal,
//                part = reached only some of its goals, ok = success, way = still flying to its goal
//   dates        kind[/body[/km]]@date, in UTC. Kinds: flyby, orbit, land, crash, impact (meant to hit), entry (into an atmosphere), lost (contact lost),
//                end (end of the mission), return (back on Earth), sample, depart, reentry (burned up on Earth), point (reached L1 or L2), near (closest to the Sun), shock (crossed the termination shock),
//                edge (left the bubble of the solar wind). Plans: plan-flyby, plan-orbit, plan-land, plan-return
//   !            at the end of the line: the flight works today (checked on 2026-12-14), ? = it may still work, not confirmed by a recent official source
// Sources: A. Siddiqi, Beyond Earth (NASA SP-2018-4041) up to 2016; landing and crash times: GCAT, J. McDowell (planet4589.org); later flights: the agency pages in sources.ts.
// Flybys of flights with Horizons data are not listed here: the download script measures them in the data itself.
export const TABLE = `
pioneer-0|Pioneer 0|1958-F09|moon|USAF|fail|
luna-e1-1|Luna E-1 No. 1|1958-F15|moon|USSR|fail|
pioneer-1|Pioneer 1|1958 ETA|moon|NASA|miss|reentry@1958-10-13
luna-e1-2|Luna E-1 No. 2|1958-F17|moon|USSR|fail|
pioneer-2|Pioneer 2|1958-F19|moon|NASA|fail|
luna-e1-3|Luna E-1 No. 3|1958-F20|moon|USSR|fail|
pioneer-3|Pioneer 3|1958 THE|moon|NASA|miss|reentry@1958-12-07
luna-1|Luna 1|1959 MU|moon|USSR|miss|flyby/moon/6400@1959-01-04T02:59
pioneer-4|Pioneer 4|1959 NU|moon|NASA|ok|flyby/moon/60000@1959-03-04T10:24
luna-e1a-5|Luna E-1A No. 5|1959-F06|moon|USSR|fail|
luna-2|Luna 2|1959 XI|moon|USSR|ok|impact/moon@1959-09-13T21:02
luna-3|Luna 3|1959 THE|moon|USSR|ok|flyby/moon@1959-10-06
pioneer-p3|Pioneer P-3|1959-F09|moon|NASA|fail|
pioneer-5|Pioneer 5|1960 ALP|sun|NASA|ok|end@1960-06-26T11:31
luna-e3-1|Luna E-3 No. 1|1960-U01|moon|USSR|fail|
luna-e3-2|Luna E-3 No. 2|1960-F06|moon|USSR|fail|
pioneer-p30|Pioneer P-30|1960-F11|moon|NASA|fail|
mars-1m-1|Mars 1M No. 1|1960-F12|mars|USSR|fail|
mars-1m-2|Mars 1M No. 2|1960-F14|mars|USSR|fail|
pioneer-p31|Pioneer P-31|1960-F18|moon|NASA|fail|
sputnik-7|Sputnik 7|1961 BET|venus|USSR|stuck|reentry@1961-02-26
venera-1|Venera 1|1961 GAM|venus|USSR|lost|lost@1961-02-17 flyby/venus/100000@1961-05-20
ranger-1|Ranger 1|1961 PHI|moon|NASA|stuck|reentry@1961-08-30
ranger-2|Ranger 2|1961 A THE|moon|NASA|stuck|reentry@1961-11-19
ranger-3|Ranger 3|1962 ALP|moon|NASA|miss|flyby/moon/36800@1962-01-28
ranger-4|Ranger 4|1962 MU|moon|NASA|part|crash/moon@1962-04-26T12:49
mariner-1|Mariner 1|1962-F07|venus|NASA|fail|
venera-2mv1-3|Venera 2MV-1 No. 3|1962 A PI|venus|USSR|stuck|
mariner-2|Mariner 2|1962 A RHO|venus|NASA|ok|end@1963-01-03
venera-2mv1-4|Venera 2MV-1 No. 4|1962 A TAU|venus|USSR|stuck|
venera-2mv2-1|Venera 2MV-2 No. 1|1962 A PHI|venus|USSR|stuck|
ranger-5|Ranger 5|1962 B ETA|moon|NASA|lost|flyby/moon/724@1962-10-21
mars-2mv4-3|Mars 2MV-4 No. 3|1962 B IOT|mars|USSR|stuck|
mars-1|Mars 1|1962 B NU|mars|USSR|lost|lost@1963-03-21 flyby/mars/197000@1963-06-19
mars-2mv3-1|Mars 2MV-3 No. 1|1962 B XI|mars|USSR|stuck|
luna-e6-2|Luna E-6 No. 2|1963-001|moon|USSR|stuck|
luna-e6-3|Luna E-6 No. 3|1963-F01|moon|USSR|fail|
luna-4|Luna 4|1963-008|moon|USSR|miss|flyby/moon/8500@1963-04-06T01:24
kosmos-21|Kosmos 21 (Zond)|1963-044|sun|USSR|stuck|
ranger-6|Ranger 6|1964-007|moon|NASA|part|impact/moon@1964-02-02T09:24
zond-3mv1-4a|Zond 3MV-1A No. 4A|1964-F01|venus|USSR|fail|
luna-e6-6|Luna E-6 No. 6|1964-F03|moon|USSR|fail|
kosmos-27|Kosmos 27 (Venera)|1964-014|venus|USSR|stuck|
zond-1|Zond 1|1964-016|venus|USSR|lost|lost@1964-05-25 flyby/venus/110000@1964-07-19
luna-e6-5|Luna E-6 No. 5|1964-F05|moon|USSR|fail|
ranger-7|Ranger 7|1964-041|moon|NASA|ok|impact/moon@1964-07-31T13:25
mariner-3|Mariner 3|1964-073|mars|NASA|fail|
mariner-4|Mariner 4|1964-077|mars|NASA|ok|flyby/mars/9846@1965-07-15T01:00 end@1967-12-31
zond-2|Zond 2|1964-078|mars|USSR|lost|lost@1965-05 flyby/mars@1965-08-06
ranger-8|Ranger 8|1965-010|moon|NASA|ok|impact/moon@1965-02-20T09:57
kosmos-60|Kosmos 60 (Luna)|1965-018|moon|USSR|stuck|
ranger-9|Ranger 9|1965-023|moon|NASA|ok|impact/moon@1965-03-24T14:08
luna-e6-8|Luna E-6 No. 8|1965-F05|moon|USSR|fail|
luna-5|Luna 5|1965-036|moon|USSR|part|crash/moon@1965-05-12T19:10
luna-6|Luna 6|1965-044|moon|USSR|miss|flyby/moon/161000@1965-06-11
zond-3|Zond 3|1965-056|moon|USSR|ok|flyby/moon@1965-07-20
luna-7|Luna 7|1965-077|moon|USSR|part|crash/moon@1965-10-07T22:08
venera-2|Venera 2|1965-091|venus|USSR|lost|flyby/venus/24000@1966-02-27T02:52
venera-3|Venera 3|1965-092|venus|USSR|lost|lost@1966-02-16 crash/venus@1966-03-01T06:56
kosmos-96|Kosmos 96 (Venera)|1965-094|venus|USSR|stuck|
luna-8|Luna 8|1965-099|moon|USSR|part|crash/moon@1965-12-06T21:51
pioneer-6|Pioneer 6|1965-105|sun|NASA|ok|end@2000-12-08
luna-9|Luna 9|1966-006|moon|USSR|ok|land/moon@1966-02-03T18:45 end@1966-02-06T22:55
kosmos-111|Kosmos 111 (Luna)|1966-017|moon|USSR|stuck|
luna-10|Luna 10|1966-027|moon|USSR|ok|orbit/moon@1966-04-03 end@1966-05-30
surveyor-1|Surveyor 1|1966-045|moon|NASA|ok|land/moon@1966-06-02T06:17 end@1967-01-07
explorer-33|Explorer 33|1966-058|moon|NASA|part|end@1971-09-15
lunar-orbiter-1|Lunar Orbiter 1|1966-073|moon|NASA|ok|orbit/moon@1966-08-14 impact/moon@1966-10-29T13:30
pioneer-7|Pioneer 7|1966-075|sun|NASA|ok|end@1995-03-31
luna-11|Luna 11|1966-078|moon|USSR|ok|orbit/moon@1966-08-27T21:49 end@1966-10-01
surveyor-2|Surveyor 2|1966-084|moon|NASA|lost|lost@1966-09-22T09:35 crash/moon@1966-09-23T03:18
luna-12|Luna 12|1966-094|moon|USSR|ok|orbit/moon@1966-10-25 end@1967-01-19
lunar-orbiter-2|Lunar Orbiter 2|1966-100|moon|NASA|ok|orbit/moon@1966-11-10 impact/moon@1967-10-11T07:12
luna-13|Luna 13|1966-116|moon|USSR|ok|land/moon@1966-12-24T18:01 end@1966-12-28
lunar-orbiter-3|Lunar Orbiter 3|1967-008|moon|NASA|ok|orbit/moon@1967-02-08 impact/moon@1967-10-09T10:27
surveyor-3|Surveyor 3|1967-035|moon|NASA|ok|land/moon@1967-04-20T00:04 end@1967-05-04
lunar-orbiter-4|Lunar Orbiter 4|1967-041|moon|NASA|ok|orbit/moon@1967-05-08T15:08 lost@1967-07-17
kosmos-159|Kosmos 159 (Luna)|1967-046|moon|USSR|stuck|reentry@1967-11-11
venera-4|Venera 4|1967-058|venus|USSR|ok|entry/venus@1967-10-18T04:35
mariner-5|Mariner 5|1967-060|venus|NASA|ok|flyby/venus@1967-10-19 end@1967-12-04
kosmos-167|Kosmos 167 (Venera)|1967-063|venus|USSR|stuck|reentry@1967-06-25
surveyor-4|Surveyor 4|1967-068|moon|NASA|lost|lost@1967-07-17T02:03
explorer-35|Explorer 35|1967-070|moon|NASA|ok|orbit/moon@1967-07-21 end@1973-06-24
lunar-orbiter-5|Lunar Orbiter 5|1967-075|moon|NASA|ok|orbit/moon@1967-08-05T16:48 impact/moon@1968-01-31T07:58
surveyor-5|Surveyor 5|1967-084|moon|NASA|ok|land/moon@1967-09-11T00:46 end@1967-12-16
zond-7kl1-4|Zond 7K-L1 No. 4|1967-F11|moon|USSR|fail|
surveyor-6|Surveyor 6|1967-112|moon|NASA|ok|land/moon@1967-11-10T01:01 end@1967-12-14
zond-7kl1-5|Zond 7K-L1 No. 5|1967-F12|moon|USSR|fail|
pioneer-8|Pioneer 8|1967-123|sun|NASA|ok|end@1996-08-22
surveyor-7|Surveyor 7|1968-001|moon|NASA|ok|land/moon@1968-01-10T01:05 end@1968-02-21
luna-e6ls-112|Luna E-6LS No. 112|1968-F01|moon|USSR|fail|
zond-4|Zond 4|1968-013|moon|USSR|part|reentry@1968-03-09T18:18
luna-14|Luna 14|1968-027|moon|USSR|ok|orbit/moon@1968-04-10T19:25
zond-7kl1-7|Zond 7K-L1 No. 7|1968-F03|moon|USSR|fail|
zond-5|Zond 5|1968-076|moon|USSR|ok|flyby/moon/1950@1968-09-18 return@1968-09-21T16:08
pioneer-9|Pioneer 9|1968-100|sun|NASA|ok|end@1983-05-19
zond-6|Zond 6|1968-101|moon|USSR|part|flyby/moon/2420@1968-11-14 return@1968-11-17
apollo-8|Apollo 8|1968-118|moon|NASA|ok|orbit/moon@1968-12-24T09:59 return@1968-12-27T15:51
venera-5|Venera 5|1969-001|venus|USSR|ok|entry/venus@1969-05-16T06:01
venera-6|Venera 6|1969-002|venus|USSR|ok|entry/venus@1969-05-17T06:05
zond-7kl1-13|Zond 7K-L1 No. 13|1969-F01|moon|USSR|fail|
luna-e8-201|Luna E-8 No. 201|1969-F04|moon|USSR|fail|
n1-3l|N1 3L (7K-L1S)|1969-F05|moon|USSR|fail|
mariner-6|Mariner 6|1969-014|mars|NASA|ok|flyby/mars/3429@1969-07-31T05:19
mars-m69-521|Mars M-69 No. 521|1969-F06|mars|USSR|fail|
mariner-7|Mariner 7|1969-030|mars|NASA|ok|flyby/mars/3430@1969-08-05T05:00
mars-m69-522|Mars M-69 No. 522|1969-F07|mars|USSR|fail|
apollo-10|Apollo 10|1969-043|moon|NASA|ok|orbit/moon@1969-05-21 return@1969-05-26T16:52
luna-e8-402|Luna E-8-5 No. 402|1969-F08|moon|USSR|fail|
n1-5l|N1 5L (7K-L1S)|1969-F10|moon|USSR|fail|
luna-15|Luna 15|1969-058|moon|USSR|part|orbit/moon@1969-07-17T10:00 crash/moon@1969-07-21T15:46
apollo-11|Apollo 11|1969-059|moon|NASA|ok|orbit/moon@1969-07-19T17:21 land/moon@1969-07-20T20:17 depart/moon@1969-07-21T17:54 return@1969-07-24T16:50
zond-7|Zond 7|1969-067|moon|USSR|ok|flyby/moon@1969-08-11 return@1969-08-14
pioneer-e|Pioneer E|1969-F12|sun|NASA|fail|
kosmos-300|Kosmos 300 (Luna)|1969-080|moon|USSR|stuck|
kosmos-305|Kosmos 305 (Luna)|1969-092|moon|USSR|stuck|
apollo-12|Apollo 12|1969-099|moon|NASA|ok|orbit/moon@1969-11-18 land/moon@1969-11-19T06:54 depart/moon@1969-11-20T14:25 return@1969-11-24T20:58
luna-e8-405|Luna E-8-5 No. 405|1970-F02|moon|USSR|fail|
apollo-13|Apollo 13|1970-029|moon|NASA|part|flyby/moon@1970-04-15 return@1970-04-17T18:07
venera-7|Venera 7|1970-060|venus|USSR|ok|land/venus@1970-12-15T05:34 end@1970-12-15T06:00
kosmos-359|Kosmos 359 (Venera)|1970-065|venus|USSR|stuck|reentry@1970-11-06
luna-16|Luna 16|1970-072|moon|USSR|ok|orbit/moon@1970-09-17 land/moon@1970-09-20T05:18 depart/moon@1970-09-21T07:43 return@1970-09-24
zond-8|Zond 8|1970-088|moon|USSR|ok|flyby/moon@1970-10-24 return@1970-10-27T13:55
luna-17|Luna 17 (Lunokhod 1)|1970-095|moon|USSR|ok|orbit/moon@1970-11-15 land/moon@1970-11-17T03:46 end@1971-09-14T13:05
apollo-14|Apollo 14|1971-008|moon|NASA|ok|orbit/moon@1971-02-04 land/moon@1971-02-05T09:18 depart/moon@1971-02-06T18:48 return@1971-02-09T21:05
mariner-8|Mariner 8|1971-F04|mars|NASA|fail|
kosmos-419|Kosmos 419 (Mars)|1971-042|mars|USSR|stuck|
mars-2|Mars 2|1971-045|mars|USSR|part|orbit/mars@1971-11-27T20:19 crash/mars@1971-11-27 end@1972-08-22
mars-3|Mars 3|1971-049|mars|USSR|part|orbit/mars@1971-12-02 land/mars@1971-12-02 end@1972-08-22
mariner-9|Mariner 9|1971-051|mars|NASA|ok|orbit/mars@1971-11-14T00:18 end@1972-10-27T22:32
apollo-15|Apollo 15|1971-063|moon|NASA|ok|orbit/moon@1971-07-29 land/moon@1971-07-30T22:16 depart/moon@1971-08-02T17:11 return@1971-08-07T20:45
luna-18|Luna 18|1971-073|moon|USSR|part|orbit/moon@1971-09-07 crash/moon@1971-09-11T07:47
luna-19|Luna 19|1971-082|moon|USSR|ok|orbit/moon@1971-10-02 end@1972-11-01
luna-20|Luna 20|1972-007|moon|USSR|ok|orbit/moon@1972-02-18 land/moon@1972-02-21T19:19 depart/moon@1972-02-22T22:58 return@1972-02-25
pioneer-10|Pioneer 10|1972-012|outer|NASA|ok|end@2003-01-23
venera-8|Venera 8|1972-021|venus|USSR|ok|land/venus@1972-07-22T09:29 end@1972-07-22T10:19
kosmos-482|Kosmos 482 (Venera)|1972-023|venus|USSR|stuck|reentry@2025-05-10
apollo-16|Apollo 16|1972-031|moon|NASA|ok|orbit/moon@1972-04-19 land/moon@1972-04-21T02:23 depart/moon@1972-04-24T01:25 return@1972-04-27T19:45
n1-7l|N1 7L (7K-LOK)|1972-F07|moon|USSR|fail|
apollo-17|Apollo 17|1972-096|moon|NASA|ok|orbit/moon@1972-12-10 land/moon@1972-12-11T19:54 depart/moon@1972-12-14T22:54 return@1972-12-19T19:25
luna-21|Luna 21 (Lunokhod 2)|1973-001|moon|USSR|ok|orbit/moon@1973-01-12 land/moon@1973-01-15T22:35 end@1973-06-03
pioneer-11|Pioneer 11|1973-019|outer|NASA|ok|end@1995-11-24
explorer-49|Explorer 49|1973-039|moon|NASA|ok|orbit/moon@1973-06-15T07:21 end@1977-08
mars-4|Mars 4|1973-047|mars|USSR|part|flyby/mars/1844@1974-02-10T15:34
mars-5|Mars 5|1973-049|mars|USSR|part|orbit/mars@1974-02-12T15:44 lost@1974-02-28
mars-6|Mars 6|1973-052|mars|USSR|part|crash/mars@1974-03-12
mars-7|Mars 7|1973-053|mars|USSR|miss|flyby/mars@1974-03-09 end@1974-03-25
mariner-10|Mariner 10|1973-085|mercury|NASA|ok|flyby/venus/5768@1974-02-05T17:01 flyby/mercury/703@1974-03-29T20:47 flyby/mercury/48069@1974-09-21T20:59 flyby/mercury/327@1975-03-16T22:39 end@1975-03-24
luna-22|Luna 22|1974-037|moon|USSR|ok|orbit/moon@1974-06-02 end@1975-11
luna-23|Luna 23|1974-084|moon|USSR|part|orbit/moon@1974-11-02 land/moon@1974-11-06T05:37 end@1974-11-09
helios-1|Helios 1|1974-097|sun|DFVLR/NASA|ok|near/sun@1975-03-15 end@1986-02-10
venera-9|Venera 9|1975-050|venus|USSR|ok|orbit/venus@1975-10-22 land/venus@1975-10-22T05:08 end@1976-03-22
venera-10|Venera 10|1975-054|venus|USSR|ok|orbit/venus@1975-10-25 land/venus@1975-10-25T05:12
viking-1|Viking 1|1975-075|mars|NASA|ok|orbit/mars@1976-06-19 land/mars@1976-07-20T11:53 end@1982-11-11
viking-2|Viking 2|1975-083|mars|NASA|ok|orbit/mars@1976-08-07 land/mars@1976-09-03T22:37 end@1980-04-12
luna-e8-412|Luna E-8-5M No. 412|1975-F05|moon|USSR|fail|
helios-2|Helios 2|1976-003|sun|DFVLR/NASA|ok|near/sun@1976-04-17 end@1980-03-03
luna-24|Luna 24|1976-081|moon|USSR|ok|orbit/moon@1976-08-14 land/moon@1976-08-18T06:36 depart/moon@1976-08-19T05:25 return@1976-08-22T17:55
voyager-2|Voyager 2|1977-076|outer|NASA|ok|shock@2007-08 edge@2018-11-05|!
voyager-1|Voyager 1|1977-084|outer|NASA|ok|shock@2004-12 edge@2012-08-25|!
pioneer-venus-1|Pioneer Venus Orbiter|1978-051|venus|NASA|ok|orbit/venus@1978-12-04T15:58 end@1992-10-08T19:22
pioneer-venus-2|Pioneer Venus Multiprobe|1978-078|venus|NASA|ok|entry/venus@1978-12-09
isee-3|ISEE-3 / ICE|1978-079|small|NASA|ok|point/l1@1978-11-20 flyby/gz/7862@1985-09-11T11:02 end@1997-05-05
venera-11|Venera 11|1978-084|venus|USSR|part|land/venus@1978-12-25T03:24 end@1980-02-01
venera-12|Venera 12|1978-086|venus|USSR|part|land/venus@1978-12-21T03:30 end@1980-04
venera-13|Venera 13|1981-106|venus|USSR|ok|land/venus@1982-03-01T03:57 end@1982-03-01T06:04
venera-14|Venera 14|1981-110|venus|USSR|ok|land/venus@1982-03-05T03:56 end@1982-03-05T04:53
venera-15|Venera 15|1983-053|venus|USSR|ok|orbit/venus@1983-10-10T03:05 end@1985-01-05
venera-16|Venera 16|1983-054|venus|USSR|ok|orbit/venus@1983-10-14T06:22 end@1984-07-10
vega-1|Vega 1|1984-125|small|USSR|ok|land/venus@1985-06-11T03:02 flyby/halley/8890@1986-03-06T07:20 end@1987-01-30
vega-2|Vega 2|1984-128|small|USSR|ok|land/venus@1985-06-15T03:00 flyby/halley/8030@1986-03-09T07:20 end@1987-03-24
sakigake|Sakigake|1985-001|small|ISAS|ok|flyby/halley/6990000@1986-03-11T04:18 end@1999-01-07
giotto|Giotto|1985-056|small|ESA|ok|flyby/halley/596@1986-03-14T00:03 flyby/earth/22000@1990-07-02 flyby/gs/200@1992-07-10 end@1992-07-23
suisei|Suisei|1985-073|small|ISAS|ok|flyby/halley/152400@1986-03-08T13:06 end@1991-02-22
fobos-1|Phobos 1|1988-058|mars|USSR|lost|lost@1988-09-02
fobos-2|Phobos 2|1988-059|mars|USSR|part|orbit/mars@1989-01-29T12:55 lost@1989-03-27T15:58
magellan|Magellan|1989-033|venus|NASA|ok|orbit/venus@1990-08-10 end@1994-10-13T10:05
galileo|Galileo|1989-084|outer|NASA|ok|entry/jupiter@1995-12-07 orbit/jupiter@1995-12-08 entry/jupiter@2003-09-21
hiten|Hiten|1990-007|moon|ISAS|ok|flyby/moon/16472@1990-03-18T20:04 orbit/moon@1993-02-15 impact/moon@1993-04-10T18:03
ulysses|Ulysses|1990-090|sun|ESA/NASA|ok|end@2009-06-30
mars-observer|Mars Observer|1992-063|mars|NASA|lost|lost@1993-08-22T00:40
clementine|Clementine|1994-004|moon|BMDO/NASA|part|orbit/moon@1994-02-19 depart/moon@1994-05-03 lost@1994-05-07
wind|Wind|1994-071|sun|NASA|ok||!
soho|SOHO|1995-065|sun|ESA/NASA|ok|point/l1@1996-02-14|!
near|NEAR Shoemaker|1996-008|small|NASA|ok|orbit/eros@2000-02-14 land/eros@2001-02-12 end@2001-02-28
mgs|Mars Global Surveyor|1996-062|mars|NASA|ok|orbit/mars@1997-09-12 lost@2006-11-02
mars-96|Mars 96|1996-064|mars|RKA|fail|reentry@1996-11-17
mars-pathfinder|Mars Pathfinder|1996-068|mars|NASA|ok|land/mars@1997-07-04T16:56 end@1997-09-27
ace|ACE|1997-045|sun|NASA|ok|point/l1@1997-12-12|!
cassini|Cassini–Huygens|1997-061|outer|NASA/ESA/ASI|ok|orbit/saturn@2004-07-01 land/titan@2005-01-14 entry/saturn@2017-09-15
lunar-prospector|Lunar Prospector|1998-001|moon|NASA|ok|orbit/moon@1998-01-11 impact/moon@1999-07-31T09:52
nozomi|Nozomi|1998-041|mars|ISAS|miss|end@2003-12-09 flyby/mars@2003-12-14
deep-space-1|Deep Space 1|1998-061|small|NASA|ok|flyby/braille@1999-07-29 flyby/borrelly/2171@2001-09-22 end@2001-12-18
mco|Mars Climate Orbiter|1998-073|mars|NASA|lost|lost@1999-09-23
mpl|Mars Polar Lander|1999-001|mars|NASA|lost|lost@1999-12-03
stardust|Stardust|1999-003|small|NASA|ok|flyby/annefrank@2002-11-02 flyby/wild2/240@2004-01-02 return@2006-01-15 flyby/tempel1/181@2011-02-15 end@2011-03-24
mars-odyssey|Mars Odyssey|2001-013|mars|NASA|ok|orbit/mars@2001-10-24 end@2026-12-07
wmap|WMAP|2001-027|space|NASA|ok|point/l2@2001-10-01 end@2010-08-20
genesis|Genesis|2001-034|sun|NASA|part|point/l1@2001-11-16 return@2004-09-08
contour|CONTOUR|2002-034|small|NASA|lost|lost@2002-08-15
hayabusa|Hayabusa|2003-019|small|JAXA|ok|orbit/itokawa@2005-09-12 sample/itokawa@2005-11-25 return@2010-06-13
mars-express|Mars Express|2003-022|mars|ESA|ok|orbit/mars@2003-12-25|!
spirit|Spirit|2003-027|mars|NASA|ok|land/mars@2004-01-04 lost@2010-03-22
opportunity|Opportunity|2003-032|mars|NASA|ok|land/mars@2004-01-25 lost@2018-06-10
spitzer|Spitzer|2003-038|space|NASA|ok|end@2020-01-30
smart-1|SMART-1|2003-043|moon|ESA|ok|orbit/moon@2004-11-15 impact/moon@2006-09-03T05:42
rosetta|Rosetta|2004-006|small|ESA|ok|flyby/steins/800@2008-09-05 flyby/lutetia/3168@2010-07-10 orbit/cg@2014-08-06 land/cg@2014-11-12 end@2016-09-30
messenger|MESSENGER|2004-030|mercury|NASA|ok|orbit/mercury@2011-03-18 impact/mercury@2015-04-30
deep-impact|Deep Impact|2005-001|small|NASA|ok|impact/tempel1@2005-07-04 flyby/hartley2/694@2010-11-04 lost@2013-08-08
mro|Mars Reconnaissance Orbiter|2005-029|mars|NASA|ok|orbit/mars@2006-03-10|!
venus-express|Venus Express|2005-045|venus|ESA|ok|orbit/venus@2006-04-11 lost@2014-11-28
new-horizons|New Horizons|2006-001|outer|NASA|ok|flyby/arrokoth/3538@2019-01-01T05:33|!
stereo-a|STEREO-A|2006-047|sun|NASA|ok||!
stereo-b|STEREO-B|2006-047|sun|NASA|ok|lost@2014-10-01
artemis-p1|ARTEMIS P1 (THEMIS-B)|2007-004|moon|NASA|ok|orbit/moon@2011-06-27|!
artemis-p2|ARTEMIS P2 (THEMIS-C)|2007-004|moon|NASA|ok|orbit/moon@2011-07-17|!
phoenix|Phoenix|2007-034|mars|NASA|ok|land/mars@2008-05-25 end@2008-11-02
kaguya|Kaguya (SELENE)|2007-039|moon|JAXA|ok|orbit/moon@2007-10-03 impact/moon@2009-06-10T18:25
dawn|Dawn|2007-043|small|NASA|ok|orbit/vesta@2011-07-16 depart/vesta@2012-09-05 orbit/ceres@2015-03-06 end@2018-10-31
change-1|Chang'e 1|2007-051|moon|CNSA|ok|orbit/moon@2007-11-05 impact/moon@2009-03-01T08:13
chandrayaan-1|Chandrayaan-1|2008-052|moon|ISRO|ok|orbit/moon@2008-11-08 impact/moon@2008-11-14 lost@2009-08-28
kepler|Kepler|2009-011|space|NASA|ok|end@2018-11-15
herschel|Herschel|2009-026|space|ESA|ok|end@2013-06-17
planck|Planck|2009-026|space|ESA|ok|end@2013-10-23
lro|Lunar Reconnaissance Orbiter|2009-031|moon|NASA|ok|orbit/moon@2009-06-23|!
lcross|LCROSS|2009-031|moon|NASA|ok|impact/moon@2009-10-09T11:35
akatsuki|Akatsuki|2010-020|venus|JAXA|ok|flyby/venus@2010-12-07 orbit/venus@2015-12-07 lost@2024-04 end@2025-09-18
ikaros|IKAROS|2010-020|venus|JAXA|ok|flyby/venus/80800@2010-12-08
change-2|Chang'e 2|2010-050|moon|CNSA|ok|orbit/moon@2010-10-06 point/l2@2011-08-25 flyby/toutatis@2012-12-13
juno|Juno|2011-040|outer|NASA|ok|orbit/jupiter@2016-07-05|!
grail-a|GRAIL-A (Ebb)|2011-046|moon|NASA|ok|orbit/moon@2011-12-31 impact/moon@2012-12-17T22:28
grail-b|GRAIL-B (Flow)|2011-046|moon|NASA|ok|orbit/moon@2012-01-01 impact/moon@2012-12-17T22:29
fobos-grunt|Fobos-Grunt|2011-065|mars|Roscosmos|stuck|reentry@2012-01-15
curiosity|Curiosity|2011-070|mars|NASA|ok|land/mars@2012-08-06|!
ladee|LADEE|2013-047|moon|NASA|ok|orbit/moon@2013-10-06 impact/moon@2014-04-18
mangalyaan|Mars Orbiter Mission|2013-060|mars|ISRO|ok|orbit/mars@2014-09-24 lost@2022-04
maven|MAVEN|2013-063|mars|NASA|ok|orbit/mars@2014-09-22 lost@2025-12-06 end@2026-06-03
change-3|Chang'e 3|2013-070|moon|CNSA|ok|orbit/moon@2013-12-06 land/moon@2013-12-14T13:11|?
gaia|Gaia|2013-074|space|ESA|ok|point/l2@2014-01-08 end@2025-03-27
change-5t1|Chang'e 5-T1|2014-065|moon|CNSA|ok|flyby/moon@2014-10-27 return@2014-10-31T22:42
hayabusa2|Hayabusa2|2014-076|small|JAXA|ok|orbit/ryugu@2018-06-27 sample/ryugu@2019-02-21 sample/ryugu@2019-07-11 depart/ryugu@2019-11-13 return@2020-12-05 flyby/torifune@2026-07-05T09:30|!
dscovr|DSCOVR|2015-007|sun|NOAA/NASA|ok|point/l1@2015-06-08|?
lisa-pathfinder|LISA Pathfinder|2015-070|space|ESA|ok|point/l1@2016-01-22 end@2017-07-18
tgo|ExoMars Trace Gas Orbiter|2016-017|mars|ESA/Roscosmos|ok|orbit/mars@2016-10-19 crash/mars@2016-10-19|!
osiris-rex|OSIRIS-REx / OSIRIS-APEX|2016-055|small|NASA|ok|orbit/bennu@2018-12-03 sample/bennu@2020-10-20 depart/bennu@2021-05-10 return@2023-09-24 plan-orbit/apophis@2029-04|!
roadster|Tesla Roadster|2018-017|sun|SpaceX|ok|
tess|TESS|2018-038|space|NASA/MIT|ok||!
insight|InSight|2018-042|mars|NASA|ok|land/mars@2018-11-26 end@2022-12-15
marco-a|MarCO-A|2018-042|mars|NASA|ok|flyby/mars@2018-11-26 lost@2019-01-04
marco-b|MarCO-B|2018-042|mars|NASA|ok|flyby/mars@2018-11-26 lost@2018-12-29
queqiao|Queqiao|2018-045|moon|CNSA|ok|point/eml2@2018-06-14|?
parker|Parker Solar Probe|2018-065|sun|NASA|ok|near/sun@2024-12-24|!
bepicolombo|BepiColombo|2018-080|mercury|ESA/JAXA|ok|orbit/mercury@2026-11-21T18:24|!
change-4|Chang'e 4|2018-103|moon|CNSA|ok|orbit/moon@2018-12-12 land/moon@2019-01-03T02:26|?
beresheet|Beresheet|2019-009|moon|SpaceIL|lost|orbit/moon@2019-04-04 crash/moon@2019-04-11T19:23
chandrayaan-2|Chandrayaan-2|2019-042|moon|ISRO|part|orbit/moon@2019-08-20 crash/moon@2019-09-06|!
solar-orbiter|Solar Orbiter|2020-010|sun|ESA/NASA|ok||!
hope|Hope (Al-Amal)|2020-047|mars|UAESA|ok|orbit/mars@2021-02-09|!
tianwen-1|Tianwen-1|2020-049|mars|CNSA|ok|orbit/mars@2021-02-10 land/mars@2021-05-14|?
perseverance|Perseverance|2020-052|mars|NASA|ok|land/mars@2021-02-18|!
change-5|Chang'e 5|2020-087|moon|CNSA|ok|orbit/moon@2020-11-28 land/moon@2020-12-01T15:11 depart/moon@2020-12-03T15:10 return@2020-12-16T17:59
lucy|Lucy|2021-093|small|NASA|way|flyby/dinkinesh/430@2023-11-01 flyby/donaldjohanson/960@2025-04-20 plan-flyby/eurybates@2027-08-12 plan-flyby/polymele@2027-09-15 plan-flyby/leucus@2028-04-18 plan-flyby/orus@2028-11-11 plan-flyby/patroclus@2033-03-02|!
dart|DART|2021-110|small|NASA|ok|impact/didymos@2022-09-26T23:14
webb|James Webb Space Telescope|2021-130|space|NASA/ESA/CSA|ok|point/l2@2022-01-24|!
capstone|CAPSTONE|2022-070|moon|NASA/Advanced Space|ok|orbit/moon@2022-11-14|?
danuri|Danuri (KPLO)|2022-094|moon|KARI|ok|orbit/moon@2022-12-16|!
artemis-1|Artemis I|2022-156|moon|NASA|ok|return@2022-12-11T17:40
equuleus|EQUULEUS|2022-156|moon|JAXA|part|lost@2023-05-18
omotenashi|OMOTENASHI|2022-156|moon|JAXA|lost|lost@2022-11-21
biosentinel|BioSentinel|2022-156|sun|NASA|ok||!
hakuto-r-1|Hakuto-R M1|2022-168|moon|ispace|lost|orbit/moon@2023-03-20 crash/moon@2023-04-25T16:40
lunar-flashlight|Lunar Flashlight|2022-168|moon|NASA|miss|end@2023-05-12
juice|JUICE|2023-053|outer|ESA|way|plan-flyby/earth@2029-01 plan-orbit/jupiter@2031-07|!
euclid|Euclid|2023-092|space|ESA|ok|point/l2@2023-07-28|!
chandrayaan-3|Chandrayaan-3|2023-098|moon|ISRO|ok|orbit/moon@2023-08-05 land/moon@2023-08-23T12:33 end@2023-09-04
luna-25|Luna 25|2023-118|moon|Roscosmos|lost|orbit/moon@2023-08-16 crash/moon@2023-08-19T11:57
aditya-l1|Aditya-L1|2023-132|sun|ISRO|ok|point/l1@2024-01-06|!
slim|SLIM|2023-137|moon|JAXA|ok|orbit/moon@2023-12-25 land/moon@2024-01-19T15:20 end@2024-08-23
psyche|Psyche|2023-157|small|NASA|way|plan-orbit/psyche@2029-07|!
peregrine|Peregrine Mission One|2024-006|moon|Astrobotic|lost|reentry@2024-01-18T21:04
im-1|Odysseus (IM-1)|2024-030|moon|Intuitive Machines|part|orbit/moon@2024-02-21 land/moon@2024-02-22T23:23 end@2024-02-29
queqiao-2|Queqiao-2|2024-051|moon|CNSA|ok|orbit/moon@2024-03-24|?
change-6|Chang'e 6|2024-083|moon|CNSA|ok|orbit/moon@2024-05-08 land/moon@2024-06-01T22:23 depart/moon@2024-06-03T23:38 return@2024-06-25T06:07
hera|Hera|2024-180|small|ESA|ok|orbit/didymos@2026-11|!
europa-clipper|Europa Clipper|2024-182|outer|NASA|way|plan-orbit/jupiter@2030-04|!
blue-ghost-1|Blue Ghost M1|2025-010|moon|Firefly|ok|orbit/moon@2025-02-13 land/moon@2025-03-02T08:34 end@2025-03-16
hakuto-r-2|Resilience (Hakuto-R M2)|2025-010|moon|ispace|lost|orbit/moon@2025-05-06 crash/moon@2025-06-05T19:17
im-2|Athena (IM-2)|2025-038|moon|Intuitive Machines|part|orbit/moon@2025-03-03 land/moon@2025-03-06T17:30 end@2025-03-07
lunar-trailblazer|Lunar Trailblazer|2025-038|moon|NASA|lost|lost@2025-02-28 end@2025-07-31
tianwen-2|Tianwen-2|2025-114|small|CNSA|ok|orbit/kamooalewa@2026-07|!
imap|IMAP|2025-215|sun|NASA|ok|point/l1@2026-01-10|!
carruthers|Carruthers Geocorona Observatory|2025-215|sun|NASA|ok|point/l1@2026-01-08|!
solar-1|SOLAR-1 (SWFO-L1)|2025-215|sun|NOAA|ok|point/l1@2026-01-23|!
escapade-blue|ESCAPADE Blue|2025-260|mars|NASA|way|plan-orbit/mars@2027-09-07|!
escapade-gold|ESCAPADE Gold|2025-260|mars|NASA|way|plan-orbit/mars@2027-09-09|!
artemis-2|Artemis II|2026-069|moon|NASA|ok|return@2026-04-11T00:07
roman|Nancy Grace Roman Space Telescope|2026-199|space|NASA|ok|point/l2@2026-12-08|!
mmx|MMX|2026-236|mars|JAXA|way|plan-orbit/mars@2027|!
`;
/** Rows of the table as objects. */
export const CATALOG = TABLE.trim().split('\n').map((l) => {
  const [id, name, tag, dest, by, result, dates, state] = l.split('|');
  return { id, name, tag, dest, by, result, state: state === '!' ? 'active' : state === '?' ? 'unknown' : 'ended', events: dates ? dates.split(' ').map((x) => { const [what, t] = x.split('@'), [kind, body, km] = what.split('/'); return { kind, body, km: km ? +km : undefined, t }; }) : [] };
});
