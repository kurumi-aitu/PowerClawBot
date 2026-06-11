# 钩子的实现


## before_session_message
> 记录当前会话id,当前的 `token` 量,记录到缓存, 并且尝试 `get_balance` 获取用户的余额，如果余额 <= 0, 则返回错误信息 `余额不足`

## after_session_message
> 获取当前的会话id, 获取当前的 `token` 量, 减去`before_session_message` 记录的值，就是本轮会话消耗的量，使用 `consume_usage` 接口提交用量消耗



