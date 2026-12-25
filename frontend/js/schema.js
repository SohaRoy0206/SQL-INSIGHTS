const SCHEMA={
USERS:{x:20,y:20,cols:['user_id PK','username','email','password_hash']},
DATASETS:{x:390,y:20,cols:['dataset_id PK','owner_user_id FK','dataset_name','source_type','created_at']},
DATABASE_TABLES:{x:760,y:20,cols:['table_id PK','dataset_id FK','table_name','row_count']},
SQL_QUERIES:{x:20,y:350,cols:['query_id PK','user_id FK','dataset_id FK','query_name','sql_text','created_at']},
QUERY_HISTORY:{x:500,y:320,cols:['execution_id PK','query_id FK (null)','user_id FK','dataset_id FK','execution_time_ms','rows_returned','execution_status','executed_at']}};
// parent, child, label, path, label x,y, "1" x,y, "N" x,y
const LINKS=[
['USERS','DATASETS','owns','M240 80H390',315,70,252,98,378,98],
['USERS','SQL_QUERIES','creates','M80 152V350',114,215,94,172,94,340],
['USERS','QUERY_HISTORY','executes','M20 110H8V572H610V540',300,564,14,130,624,558],
['DATASETS','DATABASE_TABLES','contains','M610 80H760',685,70,622,98,748,98],
['DATASETS','SQL_QUERIES','is associated with','M430 174V260H180V350',305,252,444,194,194,340],
['DATASETS','QUERY_HISTORY','is associated with','M560 174V320',625,250,574,194,574,310],
['SQL_QUERIES','QUERY_HISTORY','has executions','M240 440H500',370,430,252,460,486,460]];
