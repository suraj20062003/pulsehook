# PulseHook Sample Webhook Dispatcher
# Run this script to send sample live webhooks to your PulseHook server

Write-Host "Sending Stripe webhook to http://localhost:5000/api/webhook..." -ForegroundColor Cyan
$stripe = @{
    id = "evt_live_" + (Get-Random -Maximum 999999)
    object = "event"
    type = "payment_intent.succeeded"
    data = @{
        object = @{
            amount = 14900
            currency = "usd"
            status = "succeeded"
            customer = "cus_928172"
            description = "Enterprise Annual License"
        }
    }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://localhost:5000/api/webhook" -Method Post -Body $stripe -Headers @{
    "Content-Type" = "application/json"
    "stripe-signature" = "t=1690000000,v1=simulated_sig"
}

Start-Sleep -Milliseconds 800

Write-Host "Sending GitHub webhook..." -ForegroundColor Green
$github = @{
    ref = "refs/heads/feature/socket-stream"
    repository = @{
        name = "pulsehook-engine"
        full_name = "developer/pulsehook-engine"
        stars = 342
    }
    head_commit = @{
        id = "7b2c9a"
        message = "optimize: sub-millisecond socket dispatch"
        author = @{ name = "Suraj"; email = "suraj@pulsehook.dev" }
    }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://localhost:5000/api/webhook" -Method Post -Body $github -Headers @{
    "Content-Type" = "application/json"
    "x-github-event" = "push"
}

Start-Sleep -Milliseconds 800

Write-Host "Sending Shopify webhook..." -ForegroundColor Yellow
$shopify = @{
    id = 9081273891
    customer = @{ email = "buyer@domain.com"; first_name = "Eleanor" }
    total_price = "249.00"
    currency = "USD"
    items = @(
        @{ name = "Developer Desk Mat"; quantity = 2 }
    )
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://localhost:5000/api/webhook" -Method Post -Body $shopify -Headers @{
    "Content-Type" = "application/json"
    "x-shopify-topic" = "orders/create"
}

Write-Host "`nAll 3 webhooks dispatched! Watch them appear instantly on http://localhost:5173" -ForegroundColor Green
