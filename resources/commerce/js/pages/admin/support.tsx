import { SupportWorkspace } from '@/components/support/workspace';
import type { WorkspaceProps } from '@/components/support/ticket';

export default function AdminSupport(props: WorkspaceProps) {
    return <SupportWorkspace {...props} admin />;
}
