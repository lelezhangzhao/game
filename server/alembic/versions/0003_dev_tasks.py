"""Private development tasks and build metadata."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mysql import MEDIUMTEXT

revision = "0003_dev_tasks"
down_revision = "0002_ingot_wallets"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "dev_tasks",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("user_id", sa.Integer, nullable=False, index=True),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("messages", sa.JSON, nullable=False),
        sa.Column("image", sa.Text().with_variant(MEDIUMTEXT(), "mysql")),
        sa.Column("question", sa.JSON),
        sa.Column("question_ids", sa.JSON, nullable=False),
        sa.Column("answer", sa.JSON),
        sa.Column("lease_hash", sa.String(64)),
        sa.Column("expires", sa.DateTime),
        sa.Column("queued_at", sa.DateTime, nullable=False),
        sa.Column("version", sa.Integer, nullable=False),
    )
    op.create_table(
        "dev_builds",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("task_id", sa.String(32), nullable=False, index=True),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )


def downgrade() -> None:
    op.drop_table("dev_builds")
    op.drop_table("dev_tasks")
