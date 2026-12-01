import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';

// One row of the hello-messages table (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.4): the
// message, the identifier of the person who asked for it, and whether that person is a super-user
// or any other person. No name is stored. `expiresAt` is the moment, in seconds since 1970, after
// which DynamoDB deletes the row by itself: the table's time to live (docs/ARCHITECTURE.md
// section 5.2).
export type MessageItem = {
  messageId: string;
  userId: string;
  role: 'superuser' | 'person';
  message: string;
  createdAt: string;
  expiresAt: number;
};

// Built once per container and reused across invocations. DYNAMODB_ENDPOINT points at
// DynamoDB Local; in the cloud the template sets it to '' and the SDK default applies.
export const documentClient = DynamoDBDocumentClient.from(
  new DynamoDBClient({ endpoint: process.env.DYNAMODB_ENDPOINT || undefined }),
);

function tableName(): string {
  const name = process.env.MESSAGES_TABLE;
  if (!name) throw new Error('MESSAGES_TABLE is not set');
  return name;
}

export async function putMessage(item: MessageItem): Promise<void> {
  await documentClient.send(new PutCommand({ TableName: tableName(), Item: item }));
}
