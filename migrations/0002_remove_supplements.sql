DELETE FROM run_sources
WHERE source_id IN ('nba-scores', 'euroleague-scores', 'bafin', 'sec-form-4', 'congress');

DELETE FROM sources
WHERE id IN ('nba-scores', 'euroleague-scores', 'bafin', 'sec-form-4', 'congress');

DELETE FROM digests
WHERE category IN ('insider', 'scores');

DROP TABLE insider_trades;
DROP TABLE games;
